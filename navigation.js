'use strict';
(()=>{
 const portal='https://fernandocossa-bot.github.io/tcms-portal/';
 // Set true in BOTH module copies only after Fernando publishes module-signout.html.
 const ONE_CLICK_LOGOUT=false;
 const status=document.getElementById('nav-status');
 const say=text=>{if(status)status.textContent=text;};
 const busy=()=>window.TCMSModuleNavigation?.isBusy()===true;
 function returnToPortal(){if(busy())return;say('Opening the Portal…');window.top.location.href=portal+'home.html';}
 async function signOut(){
  if(busy())return {cancelled:true};
  const text=ONE_CLICK_LOGOUT?'Sign out of TCMS on this browser?':'Open the Portal to finish signing out? On the next page, click Sign out to end your Portal session.';
  if(!window.confirm(text))return {cancelled:true};
  const close=window.TCMSOriginalClient?.auth?.closeModule;
  if(typeof close==='function')await close();
  say(ONE_CLICK_LOGOUT?'Signing out through the Portal…':'Finish signing out using the Portal Sign out button.');
  window.top.location.replace(portal+(ONE_CLICK_LOGOUT?'module-signout.html':'home.html#sign-out'));
  return {pendingPortalSignOut:true};
 }
 window.TCMSNavigation={returnToPortal,signOut};
 document.getElementById('nav-home')?.addEventListener('click',()=>{if(!busy())window.TCMSModuleNavigation?.home();});
 document.getElementById('nav-previous')?.addEventListener('click',async()=>{if(!busy())try{await window.TCMSModuleNavigation?.previous();}catch{say('Could not open the previous page. Use Module home.');}});
 document.getElementById('nav-portal')?.addEventListener('click',returnToPortal);
 document.getElementById('nav-signout')?.addEventListener('click',async()=>{try{await signOut();}catch{say('Open the Portal and use its Sign out button to finish.');}});
})();
