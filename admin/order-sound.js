/* Order notifications and sound preferences in store settings. */
(()=>{
  let audio=null,enabled=false;
  const soundAllowed=()=>settings.orderSoundEnabled!==false;
  async function enableAudio(){
    if(!soundAllowed())return false;
    try{
      const AudioContextClass=window.AudioContext||window.webkitAudioContext;
      if(!AudioContextClass)return false;
      audio=audio||new AudioContextClass();
      if(audio.state==="suspended")await audio.resume();
      enabled=audio.state==="running";
      return enabled;
    }catch(_){return false;}
  }
  function chime(){
    if(!soundAllowed()||!enabled||!audio||audio.state!=="running")return;
    const now=audio.currentTime;
    [660,880,1046].forEach((frequency,i)=>{
      const oscillator=audio.createOscillator(),gain=audio.createGain(),start=now+i*.14;
      oscillator.type="sine";oscillator.frequency.value=frequency;
      gain.gain.setValueAtTime(0,start);gain.gain.linearRampToValueAtTime(.12,start+.025);
      gain.gain.exponentialRampToValueAtTime(.001,start+.22);
      oscillator.connect(gain);gain.connect(audio.destination);
      oscillator.start(start);oscillator.stop(start+.23);
    });
  }
  const renderBeforeSound=renderAdminPage;
  renderAdminPage=function(){
    renderBeforeSound();
    if(adminTab!=="settings")return;
    const body=$("adminContent");
    if(!body||body.querySelector("#orderNotificationSettings"))return;
    const panel=document.createElement("section");
    panel.className="admin-panel";
    panel.id="orderNotificationSettings";
    const supported="Notification" in window;
    panel.innerHTML='<h2>صوت وإشعارات الطلبات</h2><p>تحكم في تنبيه الطلبات الجديدة أثناء فتح لوحة الإدارة.</p>'+
      '<label class="admin-setting-toggle"><input type="checkbox" id="orderSoundEnabled" '+(soundAllowed()?'checked':'')+'> تشغيل صوت الطلبات</label>'+
      '<div class="admin-actions"><button type="button" class="button button-outline" id="testOrderSound" '+(soundAllowed()?'':'disabled')+'>اختبار الصوت</button>'+
      '<button type="button" class="button button-outline" id="orderNotificationPermission" '+(!supported||Notification.permission==="granted"?'disabled':'')+'>'+
      (!supported?'إشعارات المتصفح غير متاحة':Notification.permission==="granted"?'إشعارات المتصفح مفعّلة':'تفعيل إشعارات المتصفح')+'</button></div><p id="orderSoundStatus" class="notice-preview" role="status"></p>';
    body.prepend(panel);
    panel.querySelector("#orderSoundEnabled").addEventListener("change",async e=>{
      settings.orderSoundEnabled=e.target.checked;write(KEYS.settings,settings);
      panel.querySelector("#testOrderSound").disabled=!e.target.checked;
      if(e.target.checked)await enableAudio();
      panel.querySelector("#orderSoundStatus").textContent="تم حفظ إعداد الصوت";
    });
    panel.querySelector("#testOrderSound").addEventListener("click",async()=>{
      const ready=await enableAudio();if(ready)chime();
      panel.querySelector("#orderSoundStatus").textContent=ready?"تم تشغيل صوت الاختبار":"تعذر تشغيل الصوت في هذا المتصفح";
    });
    panel.querySelector("#orderNotificationPermission").addEventListener("click",async()=>{
      if(!supported)return;
      try{
        const permission=await Notification.requestPermission();
        const button=panel.querySelector("#orderNotificationPermission");
        button.disabled=permission==="granted";
        button.textContent=permission==="granted"?"إشعارات المتصفح مفعّلة":"تفعيل إشعارات المتصفح";
        panel.querySelector("#orderSoundStatus").textContent=permission==="granted"?"تم تفعيل الإشعارات":"لم يتم منح إذن الإشعارات";
      }catch(_){}
    });
  };
  document.addEventListener("DOMContentLoaded",()=>{
    const view=$("adminView");if(!view)return;
    document.addEventListener("pointerdown",()=>{if(!view.hidden&&!enabled&&soundAllowed())enableAudio();},{passive:true});
    document.addEventListener("keydown",()=>{if(!view.hidden&&!enabled&&soundAllowed())enableAudio();});
    const seen=new Set();
    const readOrders=()=>{try{const list=JSON.parse(localStorage.getItem(KEYS.orders)||"[]");return Array.isArray(list)?list:[];}catch(_){return [];}};
    readOrders().forEach(o=>seen.add(o.id));
    function showNotice(order){
      const notice=document.createElement("aside");notice.className="order-popup";notice.setAttribute("role","status");
      const copy=document.createElement("div"),title=document.createElement("strong"),detail=document.createElement("span");
      title.textContent=order.status==="محجوز"?"حجز جديد":"طلب جديد";
      detail.textContent=[order.name||"عميل",order.id||""].join(" · ");copy.append(title,detail);
      const close=document.createElement("button");close.type="button";close.textContent="×";close.setAttribute("aria-label","إغلاق الإشعار");
      close.addEventListener("click",()=>notice.remove());
      notice.append(copy,close);document.body.append(notice);setTimeout(()=>notice.remove(),7000);
      if("Notification" in window&&Notification.permission==="granted"){
        try{new Notification(title.textContent,{body:detail.textContent,tag:order.id});}catch(_){}
      }
    }
    function check(){
      const arriving=[];
      readOrders().forEach(o=>{if(!seen.has(o.id)&&["جديد","محجوز"].includes(o.status))arriving.push(o);seen.add(o.id);});
      if(arriving.length&&!view.hidden){chime();showNotice(arriving[0]);}
    }
    window.addEventListener("storage",e=>{if(e.key===KEYS.orders)check();});
    setInterval(check,1000);
  });
})();
