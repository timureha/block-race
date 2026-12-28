package com.timureha.blockrace;

import java.io.*;
import java.util.*;
import java.nio.file.Files;
import static java.nio.charset.StandardCharsets.UTF_8;

public class UpdateTest {
 static final Map<String,byte[]> server=new TreeMap<>();
 static final List<String> downloads=new ArrayList<>();
 static File root;
 static Updates.Source from(Map<String,byte[]> files){
  return path->{
   if(files==server)downloads.add(path);
   if(!files.containsKey(path))throw new FileNotFoundException(path);
   return new ByteArrayInputStream(files.get(path));
  };
 }
 static void release(String name){
  server.remove(Updates.LIST);
  server.put("index.html","<script src='/assets/game.js'></script>".getBytes(UTF_8));
  server.put("assets/game.js",name.getBytes(UTF_8));
  StringBuilder list=new StringBuilder("BR1\n");
  server.forEach((p,b)->list.append(Updates.hash(b)).append(" ").append(b.length).append(" ").append(p).append("\n"));
  server.put(Updates.LIST,list.toString().getBytes(UTF_8));
 }
 static Updates.Source apk;
 static Updates boot(String expected)throws Exception{
  Updates u=new Updates(root,apk,from(server));u.start();
  if(!new String(Updates.read(u.open("assets/game.js"),100),UTF_8).equals(expected))throw new AssertionError(expected);
  return u;
 }
 static void require(boolean value){if(!value)throw new AssertionError();}
 static void failCheck(Updates u)throws Exception{
  try{u.check();throw new AssertionError("Invalid release accepted");}
  catch(IOException expected){require(!u.pending);}
 }
 public static void main(String[] args)throws Exception{
  root=Files.createTempDirectory("block-race-test").toFile();
  try{
   release("bundled");apk=from(new TreeMap<>(server));
   Updates u=boot("bundled");u.ready();u.check();
   require(!u.pending&&downloads.equals(Arrays.asList(Updates.LIST)));
   release("new");server.remove("assets/game.js");failCheck(u);
   release("new");server.put("assets/game.js","bad".getBytes(UTF_8));failCheck(u);
   release("new");downloads.clear();u.check();
   require(u.pending&&downloads.equals(Arrays.asList(Updates.LIST,"assets/game.js")));
   require(new String(Updates.read(u.open("assets/game.js"),100),UTF_8).equals("bundled"));
   server.clear();u=boot("new");require(u.trial);u.ready();
   u=boot("new");failCheck(u);
   release("crashes");u.check();boot("crashes");
   u=boot("new");u.check();require(!u.pending);
   release("fixed");u.check();u=boot("fixed");u.ready();
   release("broken");u.check();
   Files.write(new File(new File(root,u.marker("next")),"index.html").toPath(),new byte[0]);
   u=boot("fixed");
   release("badpath");
   server.put(Updates.LIST,new String(server.get(Updates.LIST),UTF_8).replace("assets/game","assets/../game").getBytes(UTF_8));
   failCheck(u);
   System.out.println("OK: offline boot, delta, interrupted/invalid downloads, trial rollback, retry and path validation");
  }finally{Updates.discard(root);}
 }
}
