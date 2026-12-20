package in.annadata.dhwani.farmer;

import android.app.Activity;
import android.os.Bundle;
import android.webkit.*;

import java.io.*;
import java.net.*;

public class Farmer extends Activity {
    static final String HOME="https://farmer.invalid/";
    static final String API="https://api-production-56541bca.up.railway.app";
    WebView web;

    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        web=new WebView(this);
        if(android.os.Build.HARDWARE.startsWith("ranchu")) web.setLayerType(android.view.View.LAYER_TYPE_SOFTWARE,null);
        setContentView(web);
        WebSettings s=web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setGeolocationEnabled(false);
        web.addJavascriptInterface(new Network(),"Device");
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r){return true;}
            @Override public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest r){
                String name=r.getUrl().getLastPathSegment();
                if(r.getUrl().toString().equals(HOME+name)&&name.matches("[a-zA-Z0-9.-]+")){
                    String mime=URLConnection.guessContentTypeFromName(name);
                    if(name.endsWith(".js"))mime="application/javascript";
                    if(name.endsWith(".woff2"))mime="font/woff2";
                    if(name.endsWith(".css"))mime="text/css";
                    try{return new WebResourceResponse(mime,null,getAssets().open(name));}catch(IOException ignored){}
                }
                return new WebResourceResponse("text/plain","UTF-8",404,"Unavailable",null,null);
            }
        });
        web.setWebChromeClient(new WebChromeClient(){
            @Override public boolean onJsConfirm(WebView view,String url,String text,JsResult result){
                android.app.AlertDialog dialog=new android.app.AlertDialog.Builder(Farmer.this)
                    .setTitle("Dhwani Farmer").setMessage(text)
                    .setNegativeButton("Cancel",(d,i)->result.cancel())
                    .setPositiveButton("Confirm",(d,i)->result.confirm())
                    .setOnCancelListener(d->result.cancel()).create();
                android.graphics.drawable.GradientDrawable background=new android.graphics.drawable.GradientDrawable();
                background.setColor(0xfffffefa);
                background.setCornerRadius(24*getResources().getDisplayMetrics().density);
                dialog.show();
                dialog.getWindow().setBackgroundDrawable(background);
                dialog.getButton(-1).setTextColor(0xff654d3e);
                dialog.getButton(-2).setTextColor(0xff626535);
                return true;
            }
        });
        web.loadUrl(HOME+"index.html");
    }
    @Override public void onBackPressed(){
        web.evaluateJavascript("window.back ? back() : false",result->{if(!"true".equals(result))moveTaskToBack(true);});
    }
    @Override public void onDestroy(){web.destroy();super.onDestroy();}

    public class Network {
        // Read-only: the open buyer requirements. A native request, so browser origin rules do not apply.
        @JavascriptInterface public void requirements(int id,String district){
            if(!district.matches("(KA-[A-Z]{2,20})?")) return;
            new Thread(()->{
                HttpURLConnection c=null;
                int status=0; String body="";
                try{
                    c=(HttpURLConnection)new URL(API+"/api/requirements/public"+(district.isEmpty()?"":"?district="+district)).openConnection();
                    c.setConnectTimeout(12000);c.setReadTimeout(20000);c.setUseCaches(false);
                    status=c.getResponseCode();
                    ByteArrayOutputStream bytes=new ByteArrayOutputStream();
                    try(InputStream in=status>=400?c.getErrorStream():c.getInputStream()){
                        byte[] buf=new byte[8192];int n;
                        while(in!=null&&(n=in.read(buf))!=-1){if(bytes.size()+n>1000000)throw new IOException();bytes.write(buf,0,n);}
                    }
                    body=bytes.toString("UTF-8");
                }catch(Exception e){status=0;}finally{if(c!=null)c.disconnect();}
                final int code=status; final String text=body;
                runOnUiThread(()->{if(!isDestroyed())web.evaluateJavascript("demandReply("+id+","+code+","+org.json.JSONObject.quote(text)+")",null);});
            }).start();
        }
        @JavascriptInterface public void dial(String number){
            if(!number.matches("[+]?[0-9]{10,13}")) return;
            runOnUiThread(()->{
                try {
                    startActivity(new android.content.Intent(android.content.Intent.ACTION_DIAL,
                        android.net.Uri.fromParts("tel",number,null)));
                } catch(android.content.ActivityNotFoundException e) {
                    android.widget.Toast.makeText(Farmer.this,"Dialer unavailable",android.widget.Toast.LENGTH_SHORT).show();
                }
            });
        }
    }
}