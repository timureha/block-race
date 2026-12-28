package com.timureha.blockrace;

import java.io.*;
import java.util.zip.ZipFile;
import java.nio.file.Files;

// Exercise the real APK against a local dist directory or the published site.
public class ReleaseTest {
 public static void main(String[] args)throws Exception{
  File root=Files.createTempDirectory("block-race-release").toFile();
  try(ZipFile apk=new ZipFile("public/BlockRace.apk")){
   Updates.Source bundled=path->{
    java.util.zip.ZipEntry entry=apk.getEntry("assets/"+path);
    if(entry==null)throw new FileNotFoundException(path);
    return apk.getInputStream(entry);
   };
   Updates.Source network=args.length==0?path->new FileInputStream(new File("dist",path)):Updates.web(args[0]);
   Updates u=new Updates(root,bundled,path->{System.out.println("GET "+path);return network.open(path);});
   u.start();u.ready();u.check();
   Updates.Source offline=path->{throw new IOException("no network");};
   Updates next=new Updates(root,bundled,offline);next.start();
   if(u.pending&&!next.trial)throw new AssertionError();
   next.ready();
   Updates restored=new Updates(root,bundled,offline);restored.start();
   byte[] release=Updates.read(new FileInputStream("dist/game-update.txt"),131072);
   for(Updates.Entry e:Updates.parse(release))e.check(restored.open(e.path));
   System.out.println("OK: offline release verified from APK and updated assets");
  }finally{Updates.discard(root);}
 }
}
