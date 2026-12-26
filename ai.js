import {auth} from './firebase-config.js';
import {AI_ENDPOINT} from './ai-config.js';
const $=id=>document.getElementById(id);
const esc=str=>String(str??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let active=null;
export function closeAI(){if(active){active.abort();active=null}}
export function openAI({title='المساعد الدراسي',context='',pdfLoader=null}={}){
 const dialog=$('dialog'),body=$('dialogBody');
 if(dialog.open)return;
 const uid=auth.currentUser?.uid;if(!uid)return;
 const controller=new AbortController();active=controller;
 let source=String(context).slice(0,14000),history=[],busy=false;
 body.innerHTML='<div class="dialog-head"><div><span class="ai-kicker">DIGITAL MIND AI</span><h2>'+esc(title)+'</h2></div><button class="ghost" id="aiClose" type="button">×</button></div><div class="ai-notice">رسائلك ونصوص الدراسة التي تختارها تُرسل إلى خدمة الذكاء الاصطناعي Cloudflare. لا ترسل بيانات شخصية. تحقق من الإجابات.</div><div id="aiScope" class="pill">'+(source?'مع سياق المادة':'مساعد عام')+'</div><div class="ai-tools">'+(pdfLoader?'<button class="ghost" id="aiPdf" type="button">استخراج نص PDF المرفق</button>':'')+'<button class="ghost" id="aiPaste" type="button">إضافة نص محاضرة</button></div><div id="aiExtra" hidden><label>نص محاضرة إضافي<textarea id="aiExtraText" maxlength="14000" placeholder="الصق النص هنا"></textarea></label></div><div class="ai-log" id="aiLog" aria-live="polite"><div class="ai-bubble assistant">أهلاً! اسألني عن الدراسة أو اطلب شرحاً أو ملخصاً أو أسئلة MCQ.</div></div><div class="ai-quick"><button type="button" data-question="اشرح المحتوى بطريقة مبسطة" class="ghost">شرح</button><button type="button" data-question="لخص أهم النقاط" class="ghost">تلخيص</button><button type="button" data-question="أنشئ 5 أسئلة MCQ مع الإجابات" class="ghost">MCQ</button><button type="button" data-question="ترجم المصطلحات العلمية مع شرحها" class="ghost">ترجمة</button></div><form id="aiForm"><label>سؤالك<textarea id="aiQuestion" maxlength="1500" required placeholder="اكتب سؤالك الدراسي..."></textarea></label><button class="primary" id="aiSend">إرسال السؤال ↗</button><p id="aiStatus" role="status" class="muted"></p></form>';
 function live(){return !controller.signal.aborted&&auth.currentUser?.uid===uid&&dialog.open&&active===controller}
 function append(role,text){if(!live())return;const el=document.createElement('div');el.className='ai-bubble '+role;el.textContent=text;$('aiLog').appendChild(el);$('aiLog').scrollTop=$('aiLog').scrollHeight}
 function status(text){if(live())$('aiStatus').textContent=text}
 $('aiClose').onclick=()=>dialog.close();
 dialog.addEventListener('close',()=>{controller.abort();if(active===controller)active=null},{once:true});
 $('aiPaste').onclick=()=>{$('aiExtra').hidden=!$('aiExtra').hidden};
 body.querySelectorAll('[data-question]').forEach(b=>b.onclick=()=>{$('aiQuestion').value=b.dataset.question;$('aiQuestion').focus()});
 if(pdfLoader)$('aiPdf').onclick=async()=>{const b=$('aiPdf');b.disabled=true;status('جاري استخراج نص الملف…');try{const text=await pdfLoader();if(!live())return;if(!text.trim()){status('الملف لا يحتوي نصاً قابلاً للاستخراج. الصق النص يدوياً.');return}source=(source+'\n\nنص ملف PDF:\n'+text).slice(0,14000);$('aiScope').textContent='تمت إضافة نص PDF إلى السياق';status('النص جاهز؛ سيُرسل عند إرسال السؤال.');}catch{status('تعذّر قراءة PDF. يمكنك نسخ النص ولصقه.')}finally{b.disabled=false}};
 $('aiForm').onsubmit=async e=>{e.preventDefault();if(busy)return;
  if(!AI_ENDPOINT){status('المساعد يحتاج ربط خادم Cloudflare أولاً. راجع الإدارة.');return}
  let endpoint;try{endpoint=new URL(AI_ENDPOINT);if(endpoint.protocol!=='https:')throw Error()}catch{status('رابط خدمة AI غير صالح.');return}
  const question=$('aiQuestion').value.trim();if(!question)return;
  busy=true;const send=$('aiSend');send.disabled=true;$('aiQuestion').value='';append('user',question);status('جاري إعداد الإجابة…');
  try{const user=auth.currentUser;if(!user||user.uid!==uid)return;const token=await user.getIdToken();if(!live())return;
   const extra=$('aiExtra').hidden?'':$('aiExtraText').value;
   const contextText=(source+'\n'+extra).trim().slice(0,14000);
   const result=await fetch(endpoint.href,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({question,context:contextText,history:history.slice(-4)}),signal:controller.signal});
   const data=await result.json().catch(()=>({}));if(!result.ok)throw new Error(result.status===429?'تم بلوغ حد الاستخدام. جرّب لاحقاً.':result.status===401||result.status===403?'الحساب غير مخول أو انتهت الجلسة.':'خدمة الذكاء الاصطناعي غير متاحة حالياً.');
   if(!live())return;const answer=String(data.answer||'').trim();if(!answer)throw Error('لم تصل إجابة.');append('assistant',answer);history.push({role:'user',content:question},{role:'assistant',content:answer.slice(0,2500)});history=history.slice(-4);status('');
  }catch(err){if(live())status(err?.message||'تعذر الاتصال بالخدمة.')}finally{busy=false;send.disabled=false}
 };
 dialog.classList.add('ai-dialog');dialog.addEventListener('close',()=>dialog.classList.remove('ai-dialog'),{once:true});dialog.showModal();
}
export async function extractPDF(bytes){
 const pdfjs=await import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.mjs');
 pdfjs.GlobalWorkerOptions.workerSrc='https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.mjs';
 const pdf=await pdfjs.getDocument({data:bytes,isEvalSupported:false}).promise;
 let text='';try{for(let i=1;i<=Math.min(pdf.numPages,40)&&text.length<13000;i++){const page=await pdf.getPage(i),content=await page.getTextContent();const pageText=content.items.map(item=>item.str||'').join(' ').trim();if(pageText)text+='\nصفحة '+i+':\n'+pageText}return text.slice(0,13000)}finally{await pdf.destroy()}
}
