package com.timureha.blockrace;

import android.app.*;
import android.content.*;
import android.net.Uri;
import android.os.*;
import android.view.*;
import android.webkit.*;
import java.util.*;
import java.io.*;

public class Game extends Activity {
 static final String SITE="https://block-race-5mwu.onrender.com/";
 WebView page;
 ValueCallback<Uri[]> picker;
 @Override protected void onActivityResult(int request,int result,Intent data){
  super.onActivityResult(request,result,data);
  if(request!=42||picker==null)return;
  Uri uri=result==RESULT_OK&&data!=null?data.getData():null;
  List<Uri> selected=new ArrayList<>();
  if(result==RESULT_OK&&data!=null&&data.getClipData()!=null){
   ClipData clip=data.getClipData();
   for(int i=0;i<clip.getItemCount();i++){
    Uri u=clip.getItemAt(i).getUri();
    if(u!=null&&"content".equals(u.getScheme()))selected.add(u);
   }
  }else if(uri!=null&&"content".equals(uri.getScheme()))selected.add(uri);
  picker.onReceiveValue(selected.isEmpty()?null:selected.toArray(new Uri[0]));
  picker=null;
 }
 static final java.util.concurrent.ExecutorService io=java.util.concurrent.Executors.newSingleThreadExecutor();
 Updates updates;
 volatile boolean mounted,dead;
 volatile String updateStatus="idle";
 long lastCheck;
 void publishStatus(String status){
  updateStatus=status;
  runOnUiThread(()->{
   if(!dead)page.evaluateJavascript("window.dispatchEvent(new Event('game-update'))",null);
  });
 }
 void check(boolean force){
  if(dead||!mounted||updates.pending||"checking".equals(updateStatus))return;
  long now=SystemClock.elapsedRealtime();
  if(!force&&lastCheck>0&&now-lastCheck<60000)return;
  lastCheck=now;
  publishStatus("checking");
  io.execute(()->{
   try{
    updates.check();
    publishStatus(updates.pending?"pending":"current");
   }catch(IOException|RuntimeException e){publishStatus("offline");}
  });
 }
 protected void onResume(){
  super.onResume();
  if(mounted){
   if(updates.pending)page.evaluateJavascript("window.dispatchEvent(new Event('game-resume'))",null);
   else check(false);
  }
 }
 boolean trusted(Uri u){return u.toString().startsWith(SITE);}
 @Override public void onCreate(Bundle state){
  super.onCreate(state);
  getSystemService(NotificationManager.class).createNotificationChannel(
    new NotificationChannel(Reminder.CHANNEL,"Block Race",NotificationManager.IMPORTANCE_DEFAULT));
  int code=new Bridge().version();
  updates=new Updates(new File(getFilesDir(),"game-"+code),path->getAssets().open(path),Updates.web(SITE));
  page=new WebView(this);
  page.setBackgroundColor(0xff101311);
  WebSettings s=page.getSettings();
  s.setJavaScriptEnabled(true);
  s.setDomStorageEnabled(true);
  s.setAllowFileAccess(false);
  s.setAllowContentAccess(false);
  s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
  s.setSupportZoom(false);
  CookieManager.getInstance().setAcceptThirdPartyCookies(page,false);
  page.setWebChromeClient(new WebChromeClient(){
   @Override public boolean onShowFileChooser(WebView view,ValueCallback<Uri[]> callback,FileChooserParams params){
    if(picker!=null)picker.onReceiveValue(null);
    picker=callback;
    boolean audio=false;
    for(String type:params.getAcceptTypes())if(type.startsWith("audio/"))audio=true;
    try{startActivityForResult(new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE)
     .setType(audio?"audio/*":"image/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE,audio&&params.getMode()==FileChooserParams.MODE_OPEN_MULTIPLE),42);}
    catch(ActivityNotFoundException e){picker=null;callback.onReceiveValue(null);}
    return true;
   }
  });
  page.setWebViewClient(new WebViewClient(){
   @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r){
    Uri u=r.getUrl();
    if(r.isForMainFrame()&&u.toString().equals(SITE+"BlockRace.apk")){
     try{startActivity(new Intent(Intent.ACTION_VIEW,u));}catch(ActivityNotFoundException ignored){}
     return true;
    }
    return !r.isForMainFrame()||!trusted(u)||!"/".equals(u.getPath());
   }
   @Override public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest r){
    Uri u=r.getUrl(); String path=u.getPath();
    if(trusted(u)&&!r.isForMainFrame()&&(path.startsWith("/api/")||path.equals("/android-version.json")))return null;
    if(trusted(u)&&!path.contains("..")&&(!r.isForMainFrame()||path.equals("/"))){
     String file=path.equals("/")?"index.html":path.substring(1);
     String type=android.webkit.MimeTypeMap.getSingleton().getMimeTypeFromExtension(file.substring(file.lastIndexOf('.')+1));
     if(file.endsWith(".js"))type="application/javascript";
     if(file.endsWith(".webmanifest"))type="application/manifest+json";
     try{
      Map<String,String> headers=new HashMap<>();
      headers.put("Content-Security-Policy","default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; media-src 'self' blob: data:; worker-src 'self' blob:; frame-src 'none'; object-src 'none'; base-uri 'none'");
      headers.put("Cache-Control","no-store");
      InputStream stream=updates.open(file);
      // Keep assets byte-identical to the site for delta checks, but skip remote fonts offline.
      if(file.endsWith(".css")){
       String css=new String(Updates.read(stream,8388608),java.nio.charset.StandardCharsets.UTF_8);
       int end=css.indexOf("\";");
       if(end>=0&&css.startsWith("@import \"https://fonts.googleapis.com/"))css=css.substring(end+2);
       stream=new ByteArrayInputStream(css.getBytes(java.nio.charset.StandardCharsets.UTF_8));
      }
      return new WebResourceResponse(type==null?"application/octet-stream":type,"UTF-8",200,"OK",headers,stream);
     }catch(IOException ignored){}
    }
    return new WebResourceResponse("text/plain","UTF-8",404,"Not Found",null,new ByteArrayInputStream(new byte[0]));
   }
  });
  page.addJavascriptInterface(new Bridge(),"BlockRaceNative");
  setContentView(page);
  if(Build.VERSION.SDK_INT>=30){
   getWindow().getInsetsController().setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
   page.setOnApplyWindowInsetsListener((v,insets)->{
    android.graphics.Insets a=insets.getInsets(WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
    v.setPadding(a.left,a.top,a.right,a.bottom);return insets;
   });
  }
  io.execute(()->{
   try{updates.start();}catch(IOException|RuntimeException ignored){updates.current="";updates.trial=false;}
   runOnUiThread(()->{
    if(dead)return;
    page.loadUrl(SITE);
    if(updates.trial)page.postDelayed(()->{if(!dead&&!mounted)recreate();},45000);
   });
  });
 }
 public void onWindowFocusChanged(boolean focus){
  super.onWindowFocusChanged(focus);
  if(!focus||page==null)return;
  if(Build.VERSION.SDK_INT>=30)getWindow().getInsetsController().hide(WindowInsets.Type.systemBars());
  else page.setSystemUiVisibility(5894);
 }
 protected void onPause(){CookieManager.getInstance().flush();super.onPause();}
 protected void onDestroy(){dead=true;page.destroy();super.onDestroy();}
 public void onBackPressed(){
  page.evaluateJavascript("(function(){const b=document.querySelector('.modal .close');if(b){b.click();return true}return false})()",r->{if(!"true".equals(r))moveTaskToBack(true);});
 }
 public void onRequestPermissionsResult(int code,String[] p,int[] result){
  super.onRequestPermissionsResult(code,p,result);
  if(code==8)page.evaluateJavascript("window.dispatchEvent(new Event('android-permission'))",null);
 }
 public class Bridge{
  @JavascriptInterface public void gameReady(){
   runOnUiThread(()->{
    if(dead||mounted)return;
    mounted=true;
    io.execute(()->{
     try{updates.ready();}catch(IOException ignored){}
     runOnUiThread(()->check(false));
    });
   });
  }
  @JavascriptInterface public void checkGame(){runOnUiThread(()->check(true));}
  @JavascriptInterface public String gameStatus(){return updateStatus;}
  @JavascriptInterface public void applyGame(){
   runOnUiThread(()->{if(!dead&&updates.pending&&mounted){mounted=false;recreate();}});
  }
  @JavascriptInterface public int version(){
   try{return getPackageManager().getPackageInfo(getPackageName(),0).versionCode;}catch(Exception e){return 0;}
  }
  @JavascriptInterface public boolean haptics(){return getSystemService(Vibrator.class).hasVibrator();}
  @JavascriptInterface public void pulse(int count){
   Vibrator v=getSystemService(Vibrator.class);
   if(!v.hasVibrator())return;
   if(count<2)v.vibrate(VibrationEffect.createOneShot(count==0?24:12,-1));
   else v.vibrate(VibrationEffect.createWaveform(count==2?new long[]{0,15,25,20}:new long[]{0,30,35,55},-1));
  }
  @JavascriptInterface public boolean permitted(){return Reminder.allowed(Game.this);}
  @JavascriptInterface public void ask(){
   if(Build.VERSION.SDK_INT>=33)runOnUiThread(()->requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"},8));
   else runOnUiThread(()->page.evaluateJavascript("window.dispatchEvent(new Event('android-permission'))",null));
  }
  @JavascriptInterface public void daily(boolean on){Reminder.configure(Game.this,on);}
  @JavascriptInterface public void notifyGame(String key,String text){
   if(key!=null&&text!=null&&text.length()<512)Reminder.post(Game.this,key,text);
  }
  @JavascriptInterface public void download(){
   runOnUiThread(()->{
    try{
     DownloadManager.Request request=new DownloadManager.Request(Uri.parse(SITE+"BlockRace.apk"))
      .setTitle("Обновление Block Race").setMimeType("application/vnd.android.package-archive")
      .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
     if(Build.VERSION.SDK_INT>=29)request.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS,"BlockRace-"+System.currentTimeMillis()+".apk");
     getSystemService(DownloadManager.class).enqueue(request);
     android.widget.Toast.makeText(Game.this,"Открой загрузку после завершения",android.widget.Toast.LENGTH_LONG).show();
    }catch(RuntimeException error){
     try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(SITE+"BlockRace.apk")));}catch(ActivityNotFoundException ignored){}
    }
   });
  }
 }
}
