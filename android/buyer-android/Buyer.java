package in.annadata.dhwani.buyer;

import android.app.Activity;
import android.os.Bundle;
import android.webkit.*;
import android.util.Base64;

import java.io.*;
import java.net.*;
import java.util.*;
import java.util.concurrent.*;
import org.json.JSONObject;

public class Buyer extends Activity {
    static final String HOME="https://buyer.invalid/";
    WebView web;
    final ExecutorService workers=Executors.newFixedThreadPool(4);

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
        s.setGeolocationEnabled(true);          // only for "Use My Current Location"; Android asks the user
        web.addJavascriptInterface(new Network(),"Device");
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r){
                android.net.Uri u=r.getUrl();        // the only link that leaves the app: a route in Google Maps
                if(r.hasGesture()&&"https".equals(u.getScheme())&&"www.google.com".equals(u.getHost())&&"/maps/dir/".equals(u.getPath()))
                    try{startActivity(new android.content.Intent(android.content.Intent.ACTION_VIEW,u));}catch(android.content.ActivityNotFoundException ignored){}
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest r){
                if("tiles.openfreemap.org".equals(r.getUrl().getHost()) && "https".equals(r.getUrl().getScheme()))return null;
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
            @Override public void onGeolocationPermissionsShowPrompt(String origin,GeolocationPermissions.Callback answer){
                if(!HOME.startsWith(origin)){answer.invoke(origin,false,false);return;}
                if(hasLocation()){answer.invoke(origin,true,false);return;}
                locationOrigin=origin;locationAnswer=answer;
                requestPermissions(new String[]{android.Manifest.permission.ACCESS_COARSE_LOCATION,android.Manifest.permission.ACCESS_FINE_LOCATION},1);
            }
            @Override public boolean onJsConfirm(WebView view,String url,String text,JsResult result){
                android.app.AlertDialog dialog=new android.app.AlertDialog.Builder(Buyer.this)
                    .setTitle("Dhwani Buyer").setMessage(text)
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
    String locationOrigin;
    GeolocationPermissions.Callback locationAnswer;
    boolean hasLocation(){return checkSelfPermission(android.Manifest.permission.ACCESS_COARSE_LOCATION)==android.content.pm.PackageManager.PERMISSION_GRANTED;}
    @Override public void onRequestPermissionsResult(int code,String[] names,int[] results){
        super.onRequestPermissionsResult(code,names,results);
        if(locationAnswer!=null)locationAnswer.invoke(locationOrigin,hasLocation(),false);
        locationAnswer=null;
    }
    @Override public void onBackPressed(){
        web.evaluateJavascript("window.back ? back() : false",result->{if(!"true".equals(result))moveTaskToBack(true);});
    }
    @Override public void onDestroy(){workers.shutdownNow();web.destroy();super.onDestroy();}

    // Only local assets execute scripts. The server receives requests, never WebView navigation.
    public class Network {
        @JavascriptInterface public void send(int id,String base,String path,String token,String body,String key){
            workers.execute(()->{
                HttpURLConnection c=null;
                try{
                    URI host=new URI(base);
                    if(!"https".equals(host.getScheme())||host.getHost()==null||!host.getRawPath().isEmpty()||host.getRawUserInfo()!=null||host.getQuery()!=null||host.getFragment()!=null||!(path.startsWith("/api/")||path.startsWith("/media/v/")))throw new IOException();
                    c=(HttpURLConnection)new URL(base+path).openConnection();
                    c.setConnectTimeout(12000);c.setReadTimeout(25000);
                    c.setInstanceFollowRedirects(false);
                    c.setUseCaches(false);
                    if(!token.isEmpty())c.setRequestProperty("Authorization","Bearer "+token);
                    c.setRequestProperty("ngrok-skip-browser-warning","true");
                    if(!body.isEmpty()){
                        c.setDoOutput(true);
                        if(!key.isEmpty())c.setRequestProperty("Idempotency-Key",key);
                        c.setRequestProperty("Content-Type","application/json");
                        try(OutputStream out=c.getOutputStream()){out.write(body.getBytes("UTF-8"));}
                    }
                    int status=c.getResponseCode();
                    ByteArrayOutputStream bytes=new ByteArrayOutputStream();
                    try(InputStream in=status>=400?c.getErrorStream():c.getInputStream()){
                        byte[] buf=new byte[8192];int n;
                        while(in!=null&&(n=in.read(buf))!=-1){if(bytes.size()+n>5000000)throw new IOException();bytes.write(buf,0,n);}
                    }
                    String value=path.startsWith("/media/v/")&&status==200?JSONObject.quote("data:image/jpeg;base64,"+Base64.encodeToString(bytes.toByteArray(),Base64.NO_WRAP)):bytes.toString("UTF-8");
                    reply(id,status,value);
                }catch(Exception err){reply(id,0,"");}finally{if(c!=null)c.disconnect();}
            });
        }
        void reply(int id,int code,String value){
            runOnUiThread(()->{if(!isDestroyed())web.evaluateJavascript("reply("+id+","+code+","+JSONObject.quote(value)+")",null);});
        }
    }
}
