package ru.gbcceh.fund;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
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
    private static final int EXPORT_JSON=901, IMPORT_JSON=902, MAX_BYTES=8_000_000;
    private WebView web;
    private String exportBuffer;
    private boolean importing;
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        web=new WebView(this);
        web.setBackgroundColor(Color.rgb(244,244,239));
        setContentView(web);
        if(Build.VERSION.SDK_INT>=35){
            web.setOnApplyWindowInsetsListener((view,insets)->{
                android.graphics.Insets bars=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout());
                android.graphics.Insets ime=insets.getInsets(WindowInsets.Type.ime());
                view.setPadding(bars.left,bars.top,bars.right,Math.max(bars.bottom,ime.bottom));
                return WindowInsets.CONSUMED;
            });
            web.requestApplyInsets();
        }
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
            runOnUiThread(()->{
                if(exportBuffer!=null||importing){notice("Дождитесь завершения операции.");return;}
                if(payload==null||payload.getBytes(StandardCharsets.UTF_8).length>MAX_BYTES){notice("Копия слишком большая.");return;}
                exportBuffer=payload;
                Intent i=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/json");
                i.putExtra(Intent.EXTRA_TITLE,filename!=null&&filename.matches("FUND_backup_[0-9-]+\\.json")?filename:"FUND_backup.json");
                try{startActivityForResult(i,EXPORT_JSON);}catch(Exception e){exportBuffer=null;notice("Не удалось открыть сохранение файла.");}
            });
        }
        @JavascriptInterface public void importBackup(){
            runOnUiThread(()->{
                if(exportBuffer!=null||importing){notice("Дождитесь завершения операции.");return;}
                importing=true;
                Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
                try{startActivityForResult(i,IMPORT_JSON);}catch(Exception e){importing=false;notice("Не удалось открыть выбор файла.");}
            });
        }
        @JavascriptInterface public void exit(){runOnUiThread(()->finish());}
    }
    @Override protected void onActivityResult(int requestCode,int resultCode,Intent data){
        super.onActivityResult(requestCode,resultCode,data);
        if(requestCode==EXPORT_JSON){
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
            importing=false;
            if(resultCode!=RESULT_OK||data==null||data.getData()==null)return;
            Uri uri=data.getData();
            new Thread(()->{
                try(InputStream in=getContentResolver().openInputStream(uri);ByteArrayOutputStream buffer=new ByteArrayOutputStream()){
                    if(in==null)throw new IllegalStateException();
                    byte[] chunk=new byte[8192];int n;
                    while((n=in.read(chunk))!=-1){if(buffer.size()+n>MAX_BYTES)throw new IllegalArgumentException();buffer.write(chunk,0,n);}
                    event("import","payload",buffer.toString("UTF-8"));
                }catch(Exception e){notice("Не удалось открыть копию. Проверьте формат и размер файла.");}
            }).start();
        }
    }
    @Override public void onBackPressed(){if(web!=null)web.evaluateJavascript("window.FundNative && window.FundNative.back();",null);else super.onBackPressed();}
    @Override protected void onDestroy(){if(web!=null){web.removeJavascriptInterface("FundBridge");web.destroy();web=null;}super.onDestroy();}
}
