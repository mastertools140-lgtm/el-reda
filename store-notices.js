/* New product and offer notices for signed-in storefront visitors. */
document.addEventListener("DOMContentLoaded",()=>{
  if(!document.getElementById("productsGrid"))return;
  let audio=null,ready=false,account="",knownProducts=new Set(),knownOffers=new Set();
  const readList=key=>{try{const value=JSON.parse(localStorage.getItem(key)||"[]");return Array.isArray(value)?value:[];}catch(_){return [];}};
  const currentAccount=()=>typeof gameAccountId==="function"?gameAccountId():"guest";
  const snapshot=()=>{
    const ps=readList(KEYS.products).filter(p=>p&&!p.deleted);
    const now=Date.now(),os=readList(KEYS.offers).filter(o=>o&&Number(o.startsAt||0)<=now&&Number(o.endsAt)>now);
    return {ps,os};
  };
  const button=document.createElement("button");
  button.type="button";button.className="button button-quiet";button.textContent="🔔 تفعيل التنبيهات";button.hidden=true;
  document.querySelector(".header-actions")?.appendChild(button);
  async function unlock(){
    try{
      const AudioClass=window.AudioContext||window.webkitAudioContext;
      if(!AudioClass)return;
      audio=audio||new AudioClass();
      if(audio.state==="suspended")await audio.resume();
    }catch(_){}
  }
  button.addEventListener("click",async()=>{
    await unlock();
    if("Notification" in window&&Notification.permission==="default"){
      try{await Notification.requestPermission();}catch(_){}
    }
    button.textContent=audio?.state==="running"?"🔔 اختبار التنبيه":"🔔 تفعيل الصوت";
    tone();
  });
  document.addEventListener("pointerdown",()=>{if(currentAccount()!=="guest"&&audio?.state!=="running")unlock();},{passive:true});
  document.addEventListener("keydown",()=>{if(currentAccount()!=="guest"&&audio?.state!=="running")unlock();});
  function tone(){
    if(!audio||audio.state!=="running")return;
    const now=audio.currentTime;
    [660,880,1046].forEach((frequency,i)=>{
      const osc=audio.createOscillator(),gain=audio.createGain(),start=now+i*.14;
      osc.frequency.value=frequency;gain.gain.setValueAtTime(0,start);
      gain.gain.linearRampToValueAtTime(.1,start+.025);
      gain.gain.exponentialRampToValueAtTime(.001,start+.22);
      osc.connect(gain);gain.connect(audio.destination);osc.start(start);osc.stop(start+.23);
    });
  }
  function show(kind,product){
    const title=kind==="offer"?"عرض جديد":"منتج جديد";
    const notice=document.createElement("aside");notice.className="order-popup";notice.setAttribute("role","status");
    const img=document.createElement("img");img.src=settings.logo||"assets/master-tools-logo.png";img.alt="";
    const copy=document.createElement("div"),heading=document.createElement("strong"),detail=document.createElement("span");
    heading.textContent=title;detail.textContent=product?.name||"اكتشف الجديد في المتجر";copy.append(heading,detail);
    const close=document.createElement("button");close.type="button";close.textContent="×";close.setAttribute("aria-label","إغلاق الإشعار");
    close.onclick=()=>notice.remove();notice.append(img,copy,close);document.body.appendChild(notice);
    setTimeout(()=>notice.remove(),7000);
    if("Notification" in window&&Notification.permission==="granted"){
      try{new Notification(title,{body:detail.textContent,icon:img.src});}catch(_){}
    }
    tone();
  }
  function check(){
    const id=currentAccount(),signed=!!id&&id!=="guest";
    button.hidden=!signed;
    if(!signed){ready=false;account="";return;}
    const {ps,os}=snapshot();
    if(!ready||account!==id){
      account=id;ready=true;knownProducts=new Set(ps.map(p=>p.id));knownOffers=new Set(os.map(o=>o.id));return;
    }
    const newOffers=os.filter(o=>!knownOffers.has(o.id)),newProducts=ps.filter(p=>!knownProducts.has(p.id));
    ps.forEach(p=>knownProducts.add(p.id));os.forEach(o=>knownOffers.add(o.id));
    if(newOffers.length)show("offer",ps.find(p=>p.id===newOffers[0].productId));
    else if(newProducts.length)show("product",newProducts[0]);
  }
  check();
  window.addEventListener("storage",check);
  document.addEventListener("elreda-auth-state",check);
  setInterval(check,2000);
});
