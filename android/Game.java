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
 boolean trusted(Uri u){return u.toString().startsWith(SITE);}
 @Override public void onCreate(Bundle state){
  super.onCreate(state);
  getSystemService(NotificationManager.class).createNotificationChannel(
    new NotificationChannel(Reminder.CHANNEL,"Block Race",NotificationManager.IMPORTANCE_DEFAULT));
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
  page.setWebChromeClient(new WebChromeClient());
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
      headers.put("Content-Security-Policy","default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; media-src 'self' blob: data:; worker-src 'self' blob:; frame-src 'none'; object-src 'none'; base-uri 'none'");
      headers.put("Cache-Control","no-store");
      return new WebResourceResponse(type==null?"application/octet-stream":type,"UTF-8",200,"OK",headers,getAssets().open(file));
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
  page.loadUrl(SITE);
 }
 public void onWindowFocusChanged(boolean focus){
  super.onWindowFocusChanged(focus);
  if(!focus||page==null)return;
  if(Build.VERSION.SDK_INT>=30)getWindow().getInsetsController().hide(WindowInsets.Type.systemBars());
  else page.setSystemUiVisibility(5894);
 }
 protected void onPause(){CookieManager.getInstance().flush();super.onPause();}
 protected void onDestroy(){page.destroy();super.onDestroy();}
 public void onBackPressed(){
  page.evaluateJavascript("(function(){const b=document.querySelector('.modal .close');if(b){b.click();return true}return false})()",r->{if(!"true".equals(r))moveTaskToBack(true);});
 }
 public void onRequestPermissionsResult(int code,String[] p,int[] result){
  super.onRequestPermissionsResult(code,p,result);
  if(code==8)page.evaluateJavascript("window.dispatchEvent(new Event('android-permission'))",null);
 }
 public class Bridge{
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
