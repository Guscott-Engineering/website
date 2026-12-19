<?php
declare(strict_types=1);
ini_set('display_errors','0');
header('Content-Type: application/json');
header('Cache-Control: no-store');
function finish(int $code, string $state): never {
    http_response_code($code);
    echo json_encode(['state'=>$state]);
    exit;
}
$host = $_SERVER['HTTP_HOST'] ?? '';
$stage = $host === 'relaxed-red-cod-90.hostingersite.com';
if (!$stage && $host !== 'guscottengineering.com') finish(403,'disabled');
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') finish(405,'post-only');
if (($_SERVER['HTTP_ORIGIN'] ?? '') !== "https://$host" ||
    ($_SERVER['CONTENT_TYPE'] ?? '') !== 'application/json') finish(403,'invalid');
$raw = file_get_contents('php://input',false,null,0,16385);
if (strlen($raw)>16384) finish(413,'invalid');
$req = json_decode($raw,true,5);
$type = $req['type'] ?? null;
$data = $req['fields'] ?? null;
$groups = [
    'general'=>[], 'product'=>['Question'], 'support'=>['System'],
    'matched'=>['Recommendation','Primary use','Typical tasks','Priority','Budget','Style'],
    'custom'=>['Budget (USD)','Use','Resolution','Processor','Graphics','Memory type','Memory capacity','Primary storage','Additional storage','Cooling','Case size']
];
if (!is_string($type) || !isset($groups[$type]) || !is_array($data) ||
    !empty($req['website'])) finish(422,'invalid');
$limits = ['Inquiry'=>200,'Name'=>80,'Email'=>150,'Message'=>1500,'System'=>100];
$valid = array_merge(['Inquiry','Name','Email','Message'],$groups[$type]);
$body = [];
foreach ($data as $k=>$v) {
    if (!in_array($k,$valid,true) || !is_string($v) ||
        preg_match('/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/',$v) ||
        ($k!=='Message' && strpbrk($v,"\r\n")!==false) ||
        mb_strlen($v)>($limits[$k]??250)) finish(422,'invalid');
    $data[$k]=trim($v);
    if ($data[$k]!=='') $body[]=$k.': '.$data[$k];
}
$required = ['Inquiry','Name','Email'];
if (!in_array($type,['product','matched'],true)) $required[]='Message';
if ($type==='matched'||$type==='product'||$type==='support') $required=array_merge($required,$groups[$type]);
if ($type==='custom') {
    $required[]='Use';
    if (!preg_match('/^[1-9][0-9]{0,8}$/D',$data['Budget (USD)']??'')) finish(422,'invalid');
}
foreach ($required as $field) if (($data[$field]??'')==='') finish(422,'invalid');
if (!filter_var($data['Email'],FILTER_VALIDATE_EMAIL)) finish(422,'invalid');
// Each site keeps a private config outside public_html. No fallback to production.
$mode = $stage?'staging':'production';
$file = dirname(__DIR__)."/ge-$mode.json";
$config = is_readable($file)?json_decode(file_get_contents($file),true):[];
$channel = $type==='support'?'support':'sales';
$to = $config[$stage?'test':$channel]??'';
$domain = $config['domain']??'';
$key = $config['key']??'';
$region = $config['region']??'';
if (!$key || !in_array($region,['US','EU'],true) ||
    !filter_var($domain,FILTER_VALIDATE_DOMAIN,FILTER_FLAG_HOSTNAME) ||
    !filter_var($to,FILTER_VALIDATE_EMAIL) || !function_exists('curl_init')) finish(503,'disabled');
if (($req['action']??'')!=='send') finish(200,'ready');
// Limit outgoing mail, including a site-wide ceiling. Store only time buckets.
$dir = dirname(__DIR__)."/ge-$mode-limits";
if (!is_dir($dir) && !@mkdir($dir,0700)) finish(503,'disabled');
$fp=fopen("$dir/counts",'c+');
if (!$fp || !flock($fp,LOCK_EX)) finish(503,'disabled');
$slot=intdiv(time(),600);
$counts=json_decode(stream_get_contents($fp),true);
if (($counts['slot']??null)!==$slot) $counts=['slot'=>$slot,'total'=>0];
$ip=hash_hmac('sha256',$_SERVER['REMOTE_ADDR']??'', $key);
if (($counts[$ip]??0)>=3 || $counts['total']>=($stage?5:30)) finish(429,'limited');
$counts[$ip]=($counts[$ip]??0)+1;
$counts['total']++;
rewind($fp);
if (!ftruncate($fp,0) || !fwrite($fp,json_encode($counts))) finish(503,'disabled');
fclose($fp);
$base=$region==='EU'?'https://api.eu.mailgun.net':'https://api.mailgun.net';
$ch=curl_init("$base/v3/$domain/messages");
curl_setopt_array($ch,[
    CURLOPT_USERPWD=>'api:'.$key, CURLOPT_RETURNTRANSFER=>true,
    CURLOPT_CONNECTTIMEOUT=>5, CURLOPT_TIMEOUT=>15,
    CURLOPT_POSTFIELDS=>[
        'from'=>"Guscott Engineering <website@$domain>",'to'=>$to,
        'h:Reply-To'=>$data['Email'],
        'subject'=>($stage?'[STAGING] ':'').'Guscott Engineering | '.($channel==='support'?'Support':'Sales').' | '.$type,
        'text'=>implode("\n\n",$body),'o:tracking'=>'no'
    ]
]);
$res=curl_exec($ch);
if (curl_getinfo($ch,CURLINFO_RESPONSE_CODE)!==200 || empty(json_decode((string)$res,true)['id'])) finish(502,'unconfirmed');
finish(200,$stage?'test-accepted':'accepted');
