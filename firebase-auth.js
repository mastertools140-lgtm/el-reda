import { firebaseConfig, firebaseReady } from "./firebase-config.js";

const safeRead=(key,fallback={})=>{try{return JSON.parse(localStorage.getItem(key)||JSON.stringify(fallback));}catch(_){return fallback;}};
const emit=detail=>document.dispatchEvent(new CustomEvent("elreda-auth-state",{detail}));
const status=message=>{window.elRedaAuthStatusMessage=message;for(const id of ["gameAccountStatus","customerAuthStatus"]){const node=document.getElementById(id);if(node)node.textContent=message;}};
if(firebaseReady){
  try{
    const version="13.4.0";
    const {initializeApp}=await import(`https://www.gstatic.com/firebasejs/${version}/firebase-app.js`);
    const {getAuth,GoogleAuthProvider,FacebookAuthProvider,EmailAuthProvider,signInWithPopup,linkWithPopup,createUserWithEmailAndPassword,signInWithEmailAndPassword,linkWithCredential,updateProfile,onAuthStateChanged,signOut}=await import(`https://www.gstatic.com/firebasejs/${version}/firebase-auth.js`);
    const {getFirestore,doc,getDoc,setDoc,collection,getDocs,onSnapshot}=await import(`https://www.gstatic.com/firebasejs/${version}/firebase-firestore.js`);
    const {getFunctions,httpsCallable}=await import(`https://www.gstatic.com/firebasejs/${version}/firebase-functions.js`);
    const app=initializeApp(firebaseConfig),auth=getAuth(app),db=getFirestore(app),functions=getFunctions(app);
    const providersFor=u=>u.providerData.map(p=>p.providerId);
    async function sync(user){
      const ref=doc(db,"users",user.uid),snap=await getDoc(ref),cloud=snap.exists()?snap.data():{},local=safeRead("el_reda_customer",{});
      const profile={...(cloud.profile||{}),...local,name:local.name||cloud.profile?.name||user.displayName||"",email:user.email||local.email||"",providers:providersFor(user)};
      const cart=cloud.cart||safeRead("el_reda_cart",{}),gameState={...safeRead("el_reda_games",{}),...(cloud.gameState||{})};
      const account={id:user.uid,name:profile.name,email:profile.email,phone:profile.phone||"",address:profile.address||"",governorate:profile.governorate||"",avatar:profile.avatar||"",picture:user.photoURL||"",providers:profile.providers};
      localStorage.setItem("el_reda_game_account",JSON.stringify(account));localStorage.setItem("el_reda_customer",JSON.stringify({...profile,accountId:user.uid}));localStorage.setItem("el_reda_cart",JSON.stringify(cart));localStorage.setItem("el_reda_games",JSON.stringify(gameState));
      await setDoc(ref,{profile:{name:profile.name,email:profile.email,phone:profile.phone||"",address:profile.address||"",governorate:profile.governorate||"",avatar:profile.avatar||"",providers:profile.providers},cart,gameState,updatedAt:Date.now()},{merge:true});
      await setDoc(doc(db,"accountDirectory",user.uid),{uid:user.uid,...account,lastSeen:Date.now(),signedAt:Date.now()},{merge:true});
      const orders=await getDocs(collection(db,"users",user.uid,"orders"));localStorage.setItem("el_reda_orders_user_"+user.uid,JSON.stringify(orders.docs.map(x=>x.data())));emit({user:account,profile,cloud,orders:orders.docs.map(x=>x.data())});status("حسابك متصل؛ ملفك وسجل طلباتك يتزامنان مع الحساب.");
    }
    const provider=name=>{const p=name==="google"?new GoogleAuthProvider():new FacebookAuthProvider();if(name==="facebook")p.addScope("email");return p;};
    async function emailAuth(mode){const email=document.getElementById("customerAuthEmail")?.value.trim(),password=document.getElementById("customerAuthPassword")?.value||"",name=document.getElementById("customerAuthName")?.value.trim()||"";try{let result;if(mode==="signin")result=await signInWithEmailAndPassword(auth,email,password);else if(auth.currentUser){const c=EmailAuthProvider.credential(email,password);result=await linkWithCredential(auth.currentUser,c);}else result=await createUserWithEmailAndPassword(auth,email,password);if(name)await updateProfile(result.user,{displayName:name});await sync(result.user);}catch(_){status("تعذر تسجيل الدخول؛ تحقق من البريد وكلمة المرور وإعدادات Firebase.");}}
    document.addEventListener("click",e=>{const b=e.target.closest("[data-social-login]");if(b){const p=provider(b.dataset.socialLogin);(auth.currentUser?linkWithPopup(auth.currentUser,p):signInWithPopup(auth,p)).then(r=>sync(r.user)).catch(()=>status("تعذر تسجيل الدخول عبر مزود الحساب."));}const em=e.target.closest("[data-email-auth]");if(em)emailAuth(em.dataset.emailAuth);if(e.target.closest("#customerSignOut,#gameAccountLogout"))signOut(auth);});
    window.elRedaSaveProfile=async profile=>{const u=auth.currentUser;if(!u)return;await setDoc(doc(db,"users",u.uid),{profile,updatedAt:Date.now()},{merge:true});await sync(u);};
    window.elRedaCloudSync=async()=>{const u=auth.currentUser;if(!u)return;await setDoc(doc(db,"users",u.uid),{cart:safeRead("el_reda_cart",{}),gameState:safeRead("el_reda_games",{}),updatedAt:Date.now()},{merge:true});};
    window.elRedaCloudSaveOrder=async order=>{if(!order?.id||!order.deliveryTokenHash||!order.deliveryOwnerId)throw new Error("بيانات QR غير جاهزة");const {deliveryToken,deliveryQrReady,...cloudOrder}=order,u=auth.currentUser;if(u){if(order.deliveryOwnerId!==u.uid)throw new Error("حساب الطلب تغيّر أثناء الحفظ");await setDoc(doc(db,"users",u.uid,"orders",String(order.id)),{...cloudOrder,accountId:u.uid});return {ownerId:u.uid,guest:false};}if(!order.guestOrder)throw new Error("تعذر حفظ طلب الضيف");await setDoc(doc(db,"guestOrders",order.deliveryOwnerId,"orders",String(order.id)),{...cloudOrder,accountId:"",guestOrder:true,guestTokenHash:order.deliveryTokenHash});return {ownerId:order.deliveryOwnerId,guest:true};};
    const deliveryCallable=name=>httpsCallable(functions,name);
    window.elRedaFirebase={
      call:(name,data)=>deliveryCallable(name)(data).then(r=>r.data),
      updateShipmentByQr:data=>deliveryCallable("updateShipmentByQr")(data).then(r=>r.data),
      confirmDeliveryByQr:data=>deliveryCallable("confirmDeliveryByQr")(data).then(r=>r.data),
      watchDeliveryQr:(order,callback)=>{if(!order?.deliveryTokenHash)return()=>{};return onSnapshot(doc(db,"deliveryConfirmations",order.deliveryTokenHash),snap=>{if(snap.exists())callback(snap.data());});}
    };
    const qrParams=new URLSearchParams(location.search);
    if(qrParams.get("deliveryConfirm")==="1"){
      const ownerId=qrParams.get("owner")||"",orderId=qrParams.get("order")||"",token=qrParams.get("token")||"",guest=qrParams.get("guest")==="1";
      document.documentElement.lang="ar";document.documentElement.dir="rtl";
      document.body.innerHTML='<main style="max-width:520px;margin:10vh auto;padding:28px;font:18px system-ui;text-align:center;border:1px solid #ddd;border-radius:18px"><img src="assets/master-tools-logo.png" alt="ماستر تولز" style="width:72px"><h1>تأكيد استلام الطلب</h1><p id="deliveryQrMessage">طلب '+String(orderId).replace(/[&<>"']/g,"")+' · اضغط الزر بعد استلام الطلب.</p><button id="deliveryQrConfirm" style="padding:14px 24px;border:0;border-radius:10px;background:#d71920;color:white;font:inherit">تأكيد استلامي للطلب</button></main>';
      document.getElementById("deliveryQrConfirm")?.addEventListener("click",async event=>{const button=event.currentTarget;button.disabled=true;button.textContent="جارٍ تأكيد الاستلام…";try{await window.elRedaFirebase.confirmDeliveryByQr({ownerId,orderId,token,guest});document.getElementById("deliveryQrMessage").textContent="تم تسجيل استلام الطلب بنجاح. شكرًا لك.";button.hidden=true;}catch(error){document.getElementById("deliveryQrMessage").textContent=error?.message||"تعذر تأكيد الاستلام. تواصل مع المتجر.";button.disabled=false;button.textContent="إعادة المحاولة";}});
    }
    window.elRedaLoadAdminAccounts=async()=>{const token=await auth.currentUser?.getIdTokenResult();if(!token?.claims?.admin)throw new Error("admin-claim-required");const result=await getDocs(collection(db,"accountDirectory"));return Promise.all(result.docs.map(async item=>{const a=item.data(),orders=await getDocs(collection(db,"users",a.uid,"orders"));return {...a,orders:orders.docs.map(o=>o.data())};}));};
    document.addEventListener("elreda-profile-save",e=>e.detail&&window.elRedaSaveProfile(e.detail));document.addEventListener("elreda-auth-signout",()=>signOut(auth));
    onAuthStateChanged(auth,user=>{if(user)sync(user).catch(()=>status("تعذر تحميل بيانات Firebase."));else{localStorage.removeItem("el_reda_game_account");emit({user:null});}});
  }catch(error){console.error("[ماستر تولز Firebase]",error);status("تعذر الاتصال بخدمة تسجيل الدخول؛ تحقق من HTTPS وإعداد Firebase.");}
}else status("إعداد Firebase غير مكتمل؛ يمكنك استخدام الحفظ المحلي.");
