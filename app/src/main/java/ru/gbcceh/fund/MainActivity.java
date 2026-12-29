package ru.gbcceh.fund;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Matrix;
import android.media.ExifInterface;
import android.util.Base64;
import android.widget.FrameLayout;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.webkit.WebViewAssetLoader;
import org.json.JSONObject;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

public final class MainActivity extends Activity {
    private static final String APP_URL="https://appassets.androidplatform.net/assets/index.html";
    private static final int EXPORT_JSON=901, IMPORT_JSON=902, PICK_PHOTOS=903, MAX_BYTES=64_000_000;
    private WebView web;
    private String exportBuffer;
    private boolean importing;
    private String photoItem;
    private StringBuilder backupChunks;
    private String backupName;
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        FrameLayout root=new FrameLayout(this);
        root.setBackgroundColor(Color.WHITE);
        web=new WebView(this);
        web.setBackgroundColor(Color.rgb(245,245,245));
        root.addView(web,new FrameLayout.LayoutParams(-1,-1));
        if(Build.VERSION.SDK_INT>=30){
            // Apply insets to the native parent, not the WebView: its CSS
            // fixed navigation must be laid out inside the reduced viewport.
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((view,insets)->{
                android.graphics.Insets bars=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout());
                android.graphics.Insets ime=insets.getInsets(WindowInsets.Type.ime());
                android.graphics.Insets gestures=insets.getInsets(WindowInsets.Type.mandatorySystemGestures());
                view.setPadding(bars.left,bars.top,bars.right,Math.max(Math.max(bars.bottom,ime.bottom),gestures.bottom));
                return WindowInsets.CONSUMED;
            });
        }
        setContentView(root);
        root.requestApplyInsets();
        WebSettings settings=web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setSupportMultipleWindows(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        WebViewAssetLoader loader=new WebViewAssetLoader.Builder().addPathHandler("/assets/",new WebViewAssetLoader.AssetsPathHandler(this)).build();
        web.setWebViewClient(new WebViewClient(){
            @Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest request){
                Uri u=request.getUrl();
                if("https".equals(u.getScheme())&&"appassets.androidplatform.net".equals(u.getHost())){
                    WebResourceResponse answer=loader.shouldInterceptRequest(u);
                    if(answer!=null)return answer;
                }
                return new WebResourceResponse("text/plain","UTF-8",403,"Blocked",java.util.Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest request){return !APP_URL.equals(request.getUrl().toString());}
        });
        web.setWebChromeClient(new WebChromeClient());
        web.addJavascriptInterface(new Bridge(),"FundBridge");
        web.loadUrl(APP_URL);
    }
    private void event(String type,String key,String value){
        runOnUiThread(()->{
            if(web==null||isFinishing()||isDestroyed())return;
            try{
                JSONObject obj=new JSONObject();obj.put("type",type);obj.put(key,value);
                web.evaluateJavascript("window.FundNative && window.FundNative.onEvent("+JSONObject.quote(obj.toString())+");",null);
            }catch(Exception ignored){}
        });
    }
    private void notice(String message){event("notice","message",message);}
    private class Bridge {
        @JavascriptInterface public void exportBackup(String payload,String filename){
            runOnUiThread(()->prepareExport(payload,filename));
        }
        @JavascriptInterface public void beginBackup(String filename){
            runOnUiThread(()->{
                if(exportBuffer!=null||importing||backupChunks!=null){notice("Дождитесь завершения операции.");return;}
                backupChunks=new StringBuilder();backupName=filename;
            });
        }
        @JavascriptInterface public void appendBackup(String chunk){
            runOnUiThread(()->{
                if(backupChunks==null)return;
                if(chunk==null||backupChunks.length()+chunk.length()>MAX_BYTES){backupChunks=null;backupName=null;notice("Копия слишком большая.");return;}
                backupChunks.append(chunk);
            });
        }
        @JavascriptInterface public void finishBackup(){
            runOnUiThread(()->{
                if(backupChunks==null)return;
                String payload=backupChunks.toString(),filename=backupName;backupChunks=null;backupName=null;
                prepareExport(payload,filename);
            });
        }
        @JavascriptInterface public void pickPhotos(String itemId){
            runOnUiThread(()->{
                if(photoItem!=null||importing||exportBuffer!=null||backupChunks!=null){notice("Дождитесь завершения операции.");return;}
                if(itemId==null||!itemId.matches("[A-Za-z0-9_-]{1,100}")){notice("Сначала сохраните карточку.");return;}
                photoItem=itemId;
                Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*");
                i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,true);
                try{startActivityForResult(i,PICK_PHOTOS);}catch(Exception e){photoItem=null;notice("Не удалось открыть галерею.");}
            });
        }
        @JavascriptInterface public void importBackup(){
            runOnUiThread(()->{
                if(exportBuffer!=null||importing||backupChunks!=null||photoItem!=null){notice("Дождитесь завершения операции.");return;}
                importing=true;
                Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
                try{startActivityForResult(i,IMPORT_JSON);}catch(Exception e){importing=false;notice("Не удалось открыть выбор файла.");}
            });
        }
        @JavascriptInterface public void exit(){runOnUiThread(()->finish());}
    }
    private void prepareExport(String payload,String filename){
        if(exportBuffer!=null||importing||photoItem!=null){notice("Дождитесь завершения операции.");return;}
        if(payload==null||payload.length()>MAX_BYTES||payload.getBytes(StandardCharsets.UTF_8).length>MAX_BYTES){notice("Копия превышает 64 МБ.");return;}
        exportBuffer=payload;
        Intent i=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/json");
        i.putExtra(Intent.EXTRA_TITLE,filename!=null&&filename.matches("FUND_backup_[0-9-]+\\.json")?filename:"FUND_backup.json");
        try{startActivityForResult(i,EXPORT_JSON);}catch(Exception e){exportBuffer=null;notice("Не удалось открыть сохранение файла.");}
    }
    private void sendImport(String payload){
        runOnUiThread(()->{
            if(web==null||isFinishing()||isDestroyed())return;
            event("import-start","payload","");
            sendImportChunk(payload,0);
        });
    }
    private void sendImportChunk(String payload,int offset){
        if(web==null||isFinishing()||isDestroyed())return;
        if(offset>=payload.length()){importing=false;event("import-end","payload","");return;}
        int end=Math.min(payload.length(),offset+50000);
        if(end<payload.length()&&Character.isHighSurrogate(payload.charAt(end-1)))end--;
        final int next=end;
        try{
            JSONObject obj=new JSONObject();obj.put("type","import-chunk");obj.put("payload",payload.substring(offset,end));
            web.evaluateJavascript("window.FundNative && window.FundNative.onEvent("+JSONObject.quote(obj.toString())+");",v->sendImportChunk(payload,next));
        }catch(Exception e){importing=false;notice("Не удалось передать резервную копию.");}
    }
    private String compressPhoto(Uri uri) throws Exception{
        BitmapFactory.Options opts=new BitmapFactory.Options();opts.inJustDecodeBounds=true;
        try(InputStream in=getContentResolver().openInputStream(uri)){if(in==null)throw new IllegalArgumentException();BitmapFactory.decodeStream(in,null,opts);}
        if(opts.outWidth<=0||opts.outHeight<=0)throw new IllegalArgumentException();
        int sample=1;while(Math.max(opts.outWidth,opts.outHeight)/sample>2200)sample*=2;
        opts.inJustDecodeBounds=false;opts.inSampleSize=sample;
        Bitmap bitmap;
        try(InputStream in=getContentResolver().openInputStream(uri)){bitmap=BitmapFactory.decodeStream(in,null,opts);}
        if(bitmap==null)throw new IllegalArgumentException();
        try{
            int orientation=ExifInterface.ORIENTATION_NORMAL;
            try(InputStream in=getContentResolver().openInputStream(uri)){if(in!=null)orientation=new ExifInterface(in).getAttributeInt(ExifInterface.TAG_ORIENTATION,ExifInterface.ORIENTATION_NORMAL);}catch(Exception ignored){}
            Matrix matrix=new Matrix();
            switch(orientation){
                case ExifInterface.ORIENTATION_FLIP_HORIZONTAL:matrix.setScale(-1,1);break;
                case ExifInterface.ORIENTATION_ROTATE_180:matrix.setRotate(180);break;
                case ExifInterface.ORIENTATION_FLIP_VERTICAL:matrix.setScale(1,-1);break;
                case ExifInterface.ORIENTATION_TRANSPOSE:matrix.setRotate(90);matrix.postScale(-1,1);break;
                case ExifInterface.ORIENTATION_ROTATE_90:matrix.setRotate(90);break;
                case ExifInterface.ORIENTATION_TRANSVERSE:matrix.setRotate(-90);matrix.postScale(-1,1);break;
                case ExifInterface.ORIENTATION_ROTATE_270:matrix.setRotate(-90);break;
            }
            if(!matrix.isIdentity()){Bitmap rotated=Bitmap.createBitmap(bitmap,0,0,bitmap.getWidth(),bitmap.getHeight(),matrix,true);if(rotated!=bitmap)bitmap.recycle();bitmap=rotated;}
            for(int max=1500;max>=500;max-=250){
                float scale=Math.min(1f,(float)max/Math.max(bitmap.getWidth(),bitmap.getHeight()));
                if(scale<1){Bitmap reduced=Bitmap.createScaledBitmap(bitmap,Math.max(1,Math.round(bitmap.getWidth()*scale)),Math.max(1,Math.round(bitmap.getHeight()*scale)),true);if(reduced!=bitmap)bitmap.recycle();bitmap=reduced;}
                for(int quality=82;quality>=46;quality-=12){
                    ByteArrayOutputStream out=new ByteArrayOutputStream();bitmap.compress(Bitmap.CompressFormat.JPEG,quality,out);
                    if(out.size()<=260000)return "data:image/jpeg;base64,"+Base64.encodeToString(out.toByteArray(),Base64.NO_WRAP);
                }
            }
            throw new IllegalArgumentException("Фото слишком большое");
        }finally{if(!bitmap.isRecycled())bitmap.recycle();}
    }
    private void receivePhotos(Intent data,String itemId){
        java.util.ArrayList<Uri> uris=new java.util.ArrayList<>();
        if(data.getClipData()!=null){for(int i=0;i<Math.min(30,data.getClipData().getItemCount());i++){Uri u=data.getClipData().getItemAt(i).getUri();if(u!=null)uris.add(u);}}
        else if(data.getData()!=null)uris.add(data.getData());
        new Thread(()->{
            int failed=0;
            for(Uri uri:uris)try{
                JSONObject obj=new JSONObject();obj.put("itemId",itemId);obj.put("src",compressPhoto(uri));
                event("photo","payload",obj.toString());
            }catch(Exception|OutOfMemoryError ex){failed++;}
            if(failed>0)notice("Не удалось обработать фото: "+failed);
        }).start();
    }
    @Override protected void onActivityResult(int requestCode,int resultCode,Intent data){
        super.onActivityResult(requestCode,resultCode,data);
        if(requestCode==PICK_PHOTOS){
            String itemId=photoItem;photoItem=null;
            if(resultCode==RESULT_OK&&data!=null&&itemId!=null)receivePhotos(data,itemId);
        }else if(requestCode==EXPORT_JSON){
            final String payload=exportBuffer;exportBuffer=null;
            if(resultCode!=RESULT_OK||data==null||data.getData()==null||payload==null)return;
            Uri uri=data.getData();
            new Thread(()->{
                try(OutputStream out=getContentResolver().openOutputStream(uri,"wt")){
                    if(out==null)throw new IllegalStateException();
                    out.write(payload.getBytes(StandardCharsets.UTF_8));out.flush();notice("Резервная копия сохранена.");
                }catch(Exception e){notice("Не удалось сохранить копию.");}
            }).start();
        }else if(requestCode==IMPORT_JSON){
            if(resultCode!=RESULT_OK||data==null||data.getData()==null){importing=false;return;}
            Uri uri=data.getData();
            new Thread(()->{
                try(InputStream in=getContentResolver().openInputStream(uri);ByteArrayOutputStream buffer=new ByteArrayOutputStream()){
                    if(in==null)throw new IllegalStateException();
                    byte[] chunk=new byte[8192];int n;
                    while((n=in.read(chunk))!=-1){if(buffer.size()+n>MAX_BYTES)throw new IllegalArgumentException();buffer.write(chunk,0,n);}
                    sendImport(buffer.toString("UTF-8"));
                }catch(Exception e){runOnUiThread(()->importing=false);notice("Не удалось открыть копию. Проверьте формат и размер файла.");}
            }).start();
        }
    }
    @Override public void onBackPressed(){if(web!=null)web.evaluateJavascript("window.FundNative && window.FundNative.back();",null);else super.onBackPressed();}
    @Override protected void onDestroy(){if(web!=null){web.removeJavascriptInterface("FundBridge");web.destroy();web=null;}super.onDestroy();}
}
