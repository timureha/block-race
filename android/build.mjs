// Run from the repository root with Node 24, Android SDK 36 and JDK 17+.
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {homedir} from 'node:os';
const {join,resolve}=path;
const sdk=process.env.ANDROID_HOME||join(process.env.LOCALAPPDATA,'Android/Sdk');
const jdk=process.env.JAVA_HOME||'C:/Program Files/Android/Android Studio/jbr';
const bt=join(sdk,'build-tools/35.0.0'),api=join(sdk,'platforms/android-36/android.jar');
const folder=resolve('android/build');
fs.mkdirSync(folder,{recursive:true});
const tmp=fs.mkdtempSync(join(folder,'build-'));
const out=n=>join(tmp,n),java=n=>join(jdk,'bin',n+'.exe');
function run(cmd,...args){
 const r=spawnSync(cmd,args,{stdio:'inherit',windowsHide:true});
 if(r.error)throw r.error;
 if(r.status!==0)throw Error(path.basename(cmd)+' failed');
}
const {version,code}=JSON.parse(fs.readFileSync('public/android-version.json'));
const manifest=fs.readFileSync('android/AndroidManifest.xml','utf8');
if(!manifest.includes('android:versionCode="'+code+'"')||!manifest.includes('android:versionName="'+version+'"'))throw Error('Version mismatch');
run(process.execPath,'scripts/embed-block-textures.mjs');
run(process.execPath,'node_modules/typescript/bin/tsc','--noEmit');
run(process.execPath,'node_modules/vite/bin/vite.js','build');
fs.cpSync('dist',out('assets'),{recursive:true,filter:f=>!f.endsWith('.apk')});
// Use the system font offline. Skip the website's remote font request entirely.
for(const filename of fs.readdirSync(out('assets/assets')).filter(n=>n.endsWith('.css'))){
 const css=out('assets/assets/'+filename);
 fs.writeFileSync(css,fs.readFileSync(css,'utf8').replace(/@import "https:\/\/fonts\.googleapis\.com\/[^"]*";/g,''));
}
fs.cpSync('android/res',out('res'),{recursive:true});
fs.copyFileSync('public/icon-512.png',out('res/drawable/icon.png'));
for(const d of ['src','classes','dex'])fs.mkdirSync(out(d));
const aapt=join(bt,'aapt2.exe');
run(aapt,'compile','--dir',out('res'),'-o',out('res.zip'));
run(aapt,'link','-o',out('game.apk'),'-I',api,'--manifest','android/AndroidManifest.xml','--java',out('src'),out('res.zip'));
run(java('javac'),'-encoding','UTF-8','--release','11','-classpath',api,'-d',out('classes'),'android/Game.java','android/Reminder.java',out('src/com/timureha/blockrace/R.java'));
run(java('jar'),'cf',out('game.jar'),'-C',out('classes'),'.');
run(java('java'),'-cp',join(bt,'lib/d8.jar'),'com.android.tools.r8.D8','--release','--min-api','26','--lib',api,'--output',out('dex'),out('game.jar'));
run(java('jar'),'uf',out('game.apk'),'-C',out('dex'),'classes.dex','-C',tmp,'assets');
const listing=spawnSync(java('jar'),['tf',out('game.apk')],{encoding:'utf8'}).stdout.split(/\r?\n/);
for(const file of fs.readdirSync(out('assets'),{recursive:true})){
 if(fs.statSync(join(out('assets'),file)).isFile()&&!listing.includes('assets/'+file.split(path.sep).join('/')))throw Error('Missing asset: '+file);
}
run(join(bt,'zipalign.exe'),'-f','4',out('game.apk'),out('aligned.apk'));
const vault=process.env.BLOCKRACE_KEYS||join(homedir(),'.blockrace-signing');
fs.mkdirSync(vault,{recursive:true,mode:0o700});
const key=join(vault,'release.p12'),pass=join(vault,'password.txt');
if(!fs.existsSync(key)){
 if(fs.existsSync('public/BlockRace.apk')||code!==1)throw Error('Restore original signing key before upgrading');
 fs.writeFileSync(pass,randomBytes(32).toString('hex'),{flag:'wx',mode:0o600});
 run(java('keytool'),'-genkeypair','-keystore',key,'-storetype','PKCS12','-storepass:file',pass,'-keypass:file',pass,'-alias','game','-keyalg','RSA','-keysize','3072','-validity','15000','-dname','CN=Block Race');
}
const signer=(...args)=>run(java('java'),'-jar',join(bt,'lib/apksigner.jar'),...args);
signer('sign','--ks',key,'--ks-pass','file:'+pass,'--out',out('BlockRace.apk'),out('aligned.apk'));
signer('verify','--verbose',out('BlockRace.apk'));
for(const p of ['public','dist'])fs.copyFileSync(out('BlockRace.apk'),join(p,'BlockRace.apk'));
console.log('Signed APK:',resolve('public/BlockRace.apk'));
