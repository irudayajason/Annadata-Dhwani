package in.annadata.dhwani.agent;

import android.app.Activity;
import android.os.Bundle;
import android.webkit.*;
import android.util.Base64;
import android.Manifest.permission;
import java.io.*;
import java.net.*;
import java.util.*;
import java.util.concurrent.*;
import org.json.JSONObject;

public class Agent extends Activity {
    static final String HOME="https://agent.invalid/";
    WebView web;
    PermissionRequest camera;
    GeolocationPermissions.Callback location;
    String origin;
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
        s.setGeolocationEnabled(true);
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
                android.app.AlertDialog dialog=new android.app.AlertDialog.Builder(Agent.this)
                    .setTitle("Dhwani Agent").setMessage(text)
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
            @Override public void onPermissionRequest(PermissionRequest r){
                if(!HOME.equals(r.getOrigin().toString())||!Arrays.asList(r.getResources()).contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE)){r.deny();return;}
                // The emulator needs hardware composition for video surfaces.
                if(android.os.Build.HARDWARE.startsWith("ranchu")) web.setLayerType(android.view.View.LAYER_TYPE_NONE,null);
                camera=r;
                requestPermissions(new String[]{permission.CAMERA},1);
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest r){if(camera==r)camera=null;}
            @Override public void onGeolocationPermissionsShowPrompt(String url,GeolocationPermissions.Callback cb){
                if(!url.equals(HOME)&&!(url+"/").equals(HOME)){cb.invoke(url,false,false);return;}
                origin=url;location=cb;
                requestPermissions(new String[]{permission.ACCESS_COARSE_LOCATION,permission.ACCESS_FINE_LOCATION},2);
            }
        });
        web.loadUrl(HOME+"index.html");
    }
    @Override public void onRequestPermissionsResult(int code,String[] names,int[] grants){
        super.onRequestPermissionsResult(code,names,grants);
        if(code==1&&camera!=null){
            if(checkSelfPermission(permission.CAMERA)==0)camera.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
            else camera.deny();
            camera=null;
        }else if(code==2&&location!=null){
            location.invoke(origin,checkSelfPermission(permission.ACCESS_FINE_LOCATION)==0,false);
            location=null;
        }
    }
    @Override public void onBackPressed(){
        web.evaluateJavascript("window.back ? back() : false",result->{if(!"true".equals(result))moveTaskToBack(true);});
    }
    @Override public void onDestroy(){workers.shutdownNow();web.destroy();super.onDestroy();}

    // Only local assets execute scripts. The server receives requests, never WebView navigation.
    public class Network {
        @JavascriptInterface public void endPreview(){
            // Avoid SwiftShader clipping rounded cards after video capture.
            if(android.os.Build.HARDWARE.startsWith("ranchu"))
                runOnUiThread(()->web.setLayerType(android.view.View.LAYER_TYPE_SOFTWARE,null));
        }
        @JavascriptInterface public void send(int id,String base,String path,String token,String body){
            workers.execute(()->{
                HttpURLConnection c=null;
                try{
                    URI host=new URI(base);
                    if(!"https".equals(host.getScheme())||host.getHost()==null||!host.getRawPath().isEmpty()||host.getRawUserInfo()!=null||host.getQuery()!=null||host.getFragment()!=null||!path.startsWith("/api/agent/"))throw new IOException();
                    c=(HttpURLConnection)new URL(base+path).openConnection();
                    c.setConnectTimeout(12000);c.setReadTimeout(25000);
                    c.setInstanceFollowRedirects(false);
                    c.setUseCaches(false);
                    if(!token.isEmpty())c.setRequestProperty("Authorization","Bearer "+token);
                    c.setRequestProperty("ngrok-skip-browser-warning","true");
                    if(!body.isEmpty()){
                        c.setDoOutput(true);
                        JSONObject data=new JSONObject(body);
                        if(data.has("photo")){
                            String b="agent"+UUID.randomUUID();
                            c.setRequestProperty("Content-Type","multipart/form-data; boundary="+b);
                            byte[] jpg=Base64.decode(data.getString("photo").split(",",2)[1],Base64.DEFAULT);
                            data.remove("photo");
                            try(DataOutputStream out=new DataOutputStream(c.getOutputStream())){
                                for(Iterator<String> it=data.keys();it.hasNext();){
                                    String k=it.next();
                                    out.writeBytes("--"+b+"\r\nContent-Disposition: form-data; name=\""+k+"\"\r\n\r\n");
                                    out.write(data.getString(k).getBytes("UTF-8"));out.writeBytes("\r\n");
                                }
                                out.writeBytes("--"+b+"\r\nContent-Disposition: form-data; name=\"photo\"; filename=\"sample.jpg\"\r\nContent-Type: image/jpeg\r\n\r\n");
                                out.write(jpg);out.writeBytes("\r\n--"+b+"--\r\n");
                            }
                        }else{
                            c.setRequestProperty("Content-Type","application/json");
                            try(OutputStream out=c.getOutputStream()){out.write(body.getBytes("UTF-8"));}
                        }
                    }
                    int status=c.getResponseCode();
                    ByteArrayOutputStream bytes=new ByteArrayOutputStream();
                    try(InputStream in=status>=400?c.getErrorStream():c.getInputStream()){
                        byte[] buf=new byte[8192];int n;
                        while(in!=null&&(n=in.read(buf))!=-1)bytes.write(buf,0,n);
                    }
                    String value=path.endsWith("/recording")&&status==200?JSONObject.quote("data:audio/wav;base64,"+Base64.encodeToString(bytes.toByteArray(),Base64.NO_WRAP)):bytes.toString("UTF-8");
                    reply(id,status,value);
                }catch(Exception err){reply(id,0,"");}finally{if(c!=null)c.disconnect();}
            });
        }
        void reply(int id,int code,String value){
            runOnUiThread(()->{if(!isDestroyed())web.evaluateJavascript("reply("+id+","+code+","+JSONObject.quote(value)+")",null);});
        }
    }
}
