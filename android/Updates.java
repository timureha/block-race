package com.timureha.blockrace;

import java.io.*;
import java.net.*;
import java.nio.file.*;
import java.security.*;
import java.util.*;
import static java.nio.charset.StandardCharsets.UTF_8;

// An immutable directory per release. Only the marker files are replaced.
final class Updates {
 interface Source {InputStream open(String path) throws IOException;}
 static Source web(String origin){
  return path->{
   HttpURLConnection c=(HttpURLConnection)new URL(origin+path).openConnection();
   c.setInstanceFollowRedirects(false);
   c.setConnectTimeout(12000);c.setReadTimeout(30000);c.setUseCaches(false);
   c.setRequestProperty("Cache-Control","no-cache");
   try{
    if(c.getResponseCode()!=200)throw new IOException("HTTP "+c.getResponseCode());
    return new FilterInputStream(c.getInputStream()){
     public void close()throws IOException{try{super.close();}finally{c.disconnect();}}
    };
   }catch(IOException e){c.disconnect();throw e;}
  };
 }
 static final String LIST="game-update.txt";
 final File root;
 final Source bundled,network;
 String current="",good="",base="";
 volatile boolean pending;
 boolean trial;
 Updates(File folder,Source bundled,Source network){
  root=folder;this.bundled=bundled;this.network=network;
 }
 static byte[] read(InputStream raw,int limit)throws IOException{
  try(InputStream in=raw;ByteArrayOutputStream out=new ByteArrayOutputStream()){
   byte[] buffer=new byte[16384];
   for(int n;(n=in.read(buffer))!=-1;){
    if(n+out.size()>limit)throw new IOException("Asset too large");
    out.write(buffer,0,n);
   }
   return out.toByteArray();
  }
 }
 static String hash(byte[] bytes){
  try{
   byte[] digest=MessageDigest.getInstance("SHA-256").digest(bytes);
   StringBuilder b=new StringBuilder();
   for(byte v:digest)b.append(Integer.toHexString(256+(v&255)).substring(1));
   return b.toString();
  }catch(NoSuchAlgorithmException e){throw new AssertionError(e);}
 }
 static class Entry{
  String path,sha;int size;
  Entry(String line)throws IOException{
   String[] f=line.split(" ");
   if(f.length!=3||!f[0].matches("[0-9a-f]{64}")||!f[1].matches("[0-9]{1,8}")||
    !f[2].matches("(assets|blocks|sounds)/[a-zA-Z0-9_./-]+|index[.]html|favicon[.]svg|game[.]webmanifest|icon-[0-9]+[.]png")||
    f[2].contains("..")||f[2].contains("//"))throw new IOException("Bad manifest row");
   path=f[2];sha=f[0];size=Integer.parseInt(f[1]);
  }
  byte[] check(InputStream in)throws IOException{
   byte[] b=read(in,size);
   if(b.length!=size||!hash(b).equals(sha))throw new IOException("Bad asset "+path);
   return b;
  }
 }
 static List<Entry> parse(byte[] manifest)throws IOException{
  String[] lines=new String(manifest,UTF_8).split("\n");
  if(lines.length<3||!lines[0].equals("BR1"))throw new IOException("Incompatible manifest");
  List<Entry> entries=new ArrayList<>();Set<String> paths=new HashSet<>();
  int total=0;boolean script=false;
  for(int i=1;i<lines.length;i++){
   Entry e=new Entry(lines[i]);
   if(!paths.add(e.path)||e.size>8388608||(total+=e.size)>33554432)throw new IOException("Invalid asset list");
   if(e.path.endsWith(".js"))script=true;
   entries.add(e);
  }
  if(!paths.contains("index.html")||!script)throw new IOException("Incomplete game");
  return entries;
 }
 String marker(String key){
  try{
   String id=new String(Files.readAllBytes(new File(root,key).toPath()),UTF_8);
   return id.matches("[a-f0-9]{64}")?id:"";
  }catch(IOException e){return "";}
 }
 void mark(String key,String id)throws IOException{
  File tmp=new File(root,key+".tmp");
  Files.write(tmp.toPath(),id.getBytes(UTF_8));
  Files.move(tmp.toPath(),new File(root,key).toPath(),StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING);
 }
 InputStream open(String path)throws IOException{
  if(current.isEmpty())return bundled.open(path);
  return new FileInputStream(new File(new File(root,current),path));
 }
 boolean valid(String id){
  if(id.isEmpty())return false;
  File folder=new File(root,id);
  try{
   byte[] bytes=read(new FileInputStream(new File(folder,LIST)),131072);
   if(!hash(bytes).equals(id))return false;
   for(Entry e:parse(bytes))e.check(new FileInputStream(new File(folder,e.path)));
   return true;
  }catch(IOException ex){return false;}
 }
 static void discard(File file){
  File[] children=file.listFiles();
  if(children!=null)for(File child:children)discard(child);
  file.delete();
 }
 void start()throws IOException{
  root.mkdirs();
  base=hash(read(bundled.open(LIST),131072));
  good=marker("good");
  if(!valid(good))good="";
  current=good;
  String next=marker("next");
  if(!next.isEmpty()&&!next.equals(good)&&valid(next)){
   // Claim once. A crash before React mounts leaves the old good pointer intact.
   mark("rejected",next);mark("next","");trial=true;current=next;
  }else if(!next.isEmpty())mark("next","");
  File[] old=root.listFiles();
  if(old!=null)for(File folder:old){
   String name=folder.getName();
   if((name.equals("staging")||name.matches("[0-9a-f]{64}"))&&!name.equals(current)&&!name.equals(good))discard(folder);
  }
 }
 void ready()throws IOException{
  if(trial){mark("good",current);good=current;trial=false;mark("rejected","");}
 }
 void check()throws IOException{
  if(pending||trial)return;
  byte[] manifest=read(network.open(LIST),131072);
  String id=hash(manifest);
  if(id.equals(current)||current.isEmpty()&&id.equals(base)||id.equals(marker("rejected")))return;
  List<Entry> list=parse(manifest);
  File stage=new File(root,"staging");
  discard(stage);
  for(Entry e:list){
   byte[] data;
   try{data=e.check(open(e.path));}
   catch(IOException missing){data=e.check(network.open(e.path));}
   File dest=new File(stage,e.path);dest.getParentFile().mkdirs();
   Files.write(dest.toPath(),data);
  }
  Files.write(new File(stage,LIST).toPath(),manifest);
  File dest=new File(root,id);
  if(!id.equals(good))discard(dest);
  if(!dest.exists())Files.move(stage.toPath(),dest.toPath(),StandardCopyOption.ATOMIC_MOVE);
  if(!valid(id))throw new IOException("Invalid release");
  mark("next",id);pending=true;
 }
}
