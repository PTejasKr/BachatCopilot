import {api,categories,localDay,money,decimal} from "./ui";
import {changeSavingsGoals,savingsGoalView} from "./savings-goals-state.mjs";
import {trackShares,changeSettlement} from "./share-state.mjs";
import {billTransition} from "./home-state.mjs";
import {priceInPaise} from "./money-state.mjs";
import {initialCatalog,availableCategories} from "./workspace-catalog";
import {addDays} from "./overview-data";
import {accountRequest} from "./account-entry";
import {exportWorkspace,exportActivity} from "./workspace-download";

const same=(a,b)=>a.trim().toLowerCase()===b.trim().toLowerCase();
const amountPattern=/(?:₹|\b(?:rs\.?|inr|rupees?)\s*)?\s*(\d(?:[\d,]*\d)?(?:\.\d{1,2})?)\s*(?:rupees?\b|rs\b)?/i;
const numberWords=Object.fromEntries("zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ").map((word,i)=>[word,i]));
"twenty thirty forty fifty sixty seventy eighty ninety".split(" ").forEach((word,i)=>{numberWords[word]=(i+2)*10});
const scales={hundred:100,thousand:1000,lakh:100000,lakhs:100000,crore:10000000};
const wordToken=Object.keys({...numberWords,...scales}).join("|");
const phrase=new RegExp("\\b(?:"+wordToken+"|\\d+(?=\\s+(?:hundred|thousand|lakhs?|crore)\\b))(?:[ -]+(?:and[ -]+)?(?:"+wordToken+"|\\d+)\\b)*\\b","gi");

// Speech recognition can mix digits and words in one amount. A conjunction
// belongs to a number only after a scale, never between separate purchases.
function normalizeSpeech(text){
  if(/\b(?:sms|debited|group|invite|join|category|merchant)\b|https?:\/\//i.test(text))return text;
  return text.replace(phrase,words=>{
    if(!/\s|-/.test(words)&&!/\brupees?\b|₹|\b(?:spent|split|among|between|bill|salary|expense|goal|received|paid|earned|income)\b/i.test(text))return words;
    const tokens=words.toLowerCase().split(/[ -]+/);
    let total=0,group=0,lastScale=Infinity,previous=null;
    for(const token of tokens){
      if(token==="and"){
        if(previous!=="scale")return words;
        continue;
      }
      const scale=scales[token];
      if(scale){
        if(!group)return words;
        if(scale===100){
          if(group>=100)return words;
          group*=100;
        }else{
          if(scale>=lastScale)return words;
          total+=group*scale;group=0;lastScale=scale;
        }
        previous="scale";
      }else{
        const value=numberWords[token]??Number(token);
        if(typeof previous==="number"&&!(previous>=20&&previous%10===0&&value<10))return words;
        group+=value;
        previous=value;
      }
    }
    return String(total+group);
  });
}

const datePattern=/\b\d{4}-\d\d-\d\d\b/;
function categoryFor(text){
  return categories.find(name=>text.toLowerCase().includes(name.toLowerCase()))||
    (/coffee|tea\b|chai|lunch|dinner|swiggy|zomato|grocery|groceries|breakfast|pizza|cafe|bakery/i.test(text)?"Food":
     /\b(?:uber|cab|taxi|train|bus|ola|metro|rapido)\b/i.test(text)?"Travel":
     /electricity|netflix|mobile|recharge|internet/i.test(text)?"Bills":"Shopping");
}
const tidy=text=>text.replace(/^[\s:.,-]+|[\s:.,!?-]+$/g,"").trim();
const reply=(text,action,more={})=>({reply_text:text,speech_text:text,mode:"local",action,...more});
const review=(text,kind,fields)=>reply(text,{kind,...fields});
const rows=(title,list)=>reply([title,...list.slice(0,10),...(!list.length?["Nothing here yet."]:[])].join("\n").slice(0,1160));
const help="Try “Spent ₹250 on lunch”, “Add salary ₹40,000”, “Create goal Laptop ₹50,000”, “Split ₹900 among 3”, “Show my bills” or “Set Food budget to ₹4,000”.";
const cleanName=s=>tidy(s.replace(/\b(?:please|create|new|add|my|a|an|the|set up|set|record|log|i|spent|paid|bought|received|earned|income|expense|bill|goal|savings|target|called|named|for|on|at|to|from|of|due|by|today|yesterday|tomorrow|remind me|subscription|recurring|trial|worth|amount|is|as|in|rupees)\b/gi," ").replace(/\s+/g," "));
const ask=(question,text)=>reply(text,null,{needs:question});
function unique(list,name){
  const matches=list.filter(row=>same(row.name||row.merchant||row.label,name));
  return matches.length===1?matches[0]:null;
}

function batch(entries){
  entries=entries.map(row=>{
    if(row.kind!=="expense"||row.category!=="Shopping"||!/^\s*(?:taxi|bakery)\s*$/i.test(row.merchant))return row;
    return {...row,category:categoryFor(row.merchant)};
  });
  const text=entries.length===1?"Check this entry before saving.":"I found "+entries.length+" entries. Check them before saving.";
  return review(text,"batch",{entries});
}

export async function prepareChat(text,options){
  const {mode,task}=options;
  const raw=text.trim();
  if(/https?:\/\/\S+/i.test(raw)&&/^(?:https?:\/\/|(?:please )?(?:compare|check|buy smart|look up|find price)\b)/i.test(raw)){
    return reply("Review the product link below. Check the price and delivery before comparing.",null,{tool:"buy-smart"});
  }
  if(options.purchase && /^(?:log|add|record|i bought|i purchased) (?:it|this|that)(?: as an? expense)?[.! ]*$/i.test(raw)&&!options.purchase.price)
    return reply("What’s the price of the "+options.purchase.item+"? I need the amount before I can draft it.");
  if(/^(?:how much|what(?:'s| is)|show|tell me)\b/i.test(raw)&&/\b(?:left|remaining|available)\b/i.test(raw)&&!/\b(?:last|previous|next|yesterday|after|if)\b/i.test(raw)){
    const matches=options.summary.categories.filter(c=>raw.toLowerCase().includes(c.name.toLowerCase()));
    if(matches.length===1){
      const c=matches[0];
      return reply(c.name+" · "+money(Math.abs(c.remaining_paise))+(c.remaining_paise<0?" over budget.":" left.")+" You’ve spent "+money(c.spent)+" of "+money(c.budget)+".");
    }
  }
  // A purchase follow-up should use the conversation context, not start a log.
  if(!task&&(/\b(?:can i|should i|may i|could i|what if|what about|how about|can we)\b/i.test(raw)||
    options.purchase&&/^(?:so\s+)?(?:it costs\s+|instead\s+|for\s+|at\s+)?(?:₹|rs\.?|rupees?|inr)?\s*\d[\d,.]*(?:\s*rupees?)?[.?! ]*$/i.test(raw)))return null;
  const q=normalizeSpeech(raw)
    .replace(/^(?:please |can you |could you |i want to )+/i,"")
    .replace(/^₹?([\d,]+)\s*(?:रुपये\s*)?को\s*(\d+)\s*लोगों में बाँटें[।. ]*$/,"Split ₹$1 among $2");
  if(/^(?:add |log |record )?(?:an? )?(?:receipt|scan receipt|scan a receipt|invoice|check my bill|import csv|import data|compare prices)\b/i.test(q)||/^https?:\/\//i.test(q)){
    return reply("Attach your file or listing here for review.",null,{tool:/import/i.test(q)?"import":/compare|https:/i.test(q)?"buy-smart":/bill|invoice/i.test(q)?"xray":"receipt"});
  }
  if(/^(bank email|bank alert|sms|bank sms)$/i.test(q))return ask("SMS","Paste a debit alert here. Remove account numbers and security codes first.");
  if(/\b(?:otp|one.time password|api key|password)\b/i.test(q))return reply("Keep passwords, API keys and security codes out of chat.");
  if(/\b(?:recurring|repeats?|subscriptions?)\b/i.test(q)&&/^(what|which|show|list|open|find)/i.test(q)){
    const repeated=options.summary.recurring?.items||[];
    return rows("Possible regular payments",repeated.map(item=>item.merchant+" · "+money(item.amount_paise)));
  }
  if(/^(?:compare |show |how |what |did ).*(?:last month|previous month)/i.test(q)){
    const end=addDays(localDay().slice(0,7)+"-01",-1);
    const previous=await api("ledger/summary?day="+end,options.snapshot);
    const diff=options.summary.spent-previous.spent;
    return reply("This month so far: "+money(options.summary.spent)+". Last month in full: "+money(previous.spent)+". "+(diff===0?"Same total.":money(Math.abs(diff))+(diff>0?" more":" less")+" so far."));
  }
  if(/^show (?:my )?duplicates/i.test(q)){
    const seen=new Set(),duplicates=[];
    for(const row of options.data.state.entries){
      const key=[row.date,row.merchant.toLowerCase(),row.amount_paise].join("|");
      if(seen.has(key))duplicates.push(row.date+" · "+row.merchant+" · "+money(row.amount_paise));
      seen.add(key);
    }
    return rows("Possible duplicate expenses",duplicates);
  }
  const question=/^(?:(?:so|then|but)[ ,]+)?(?:did|do|does|how|why|where|who|when|which|what|is|should|could|can|would|may|am|are|will|have|has)\b/i.test(q)||/[?？]\s*$/.test(q);
  const capture=!question&&(["expense","income"].includes(task)||!task&&!/\b(?:put aside|save up|can i|should i|afford|purchase|how much|what about|may i|is it|want to buy|thinking of buying|what if|switch|rename|invite|join|share|settle|compare|transfer|adjust|shift|move)\b/i.test(q)&&!/^(?:how|what|can|could|is|should|why|show|list|find|open|split|divide|share|pay |mark|settle|switch|set|adjust|shift|move|transfer|buy|check|create)\b/i.test(q)&&
    !/\b(?:bill|goal|budget|category|group|trial|subscription|sms|debited|remind|export)\b|[?？]/i.test(q)&&
    !/^(?:i bought|i purchased|log|record|add) (?:it|this|that)\b/i.test(q)&&
    (/\b(?:spent|paid|bought|earned|received|salary|income|expense)\b|खर्च|मिले/i.test(q)||/(?:₹|rs\.?|inr)?\s*\d+/i.test(q)));
  if(capture){
    if(/(?:\$|€|£|\b(?:dollars?|usd|eur|gbp)\b)/i.test(q))return reply("Please give the amounts in INR.");
    if(mode!=="demo"){
      try{
        const parsed=await api("ledger/expense-draft",{text:q,batch:true});
        if(parsed.entries?.length)return batch(parsed.entries.map(row=>({...row,date:row.date||localDay()})));
      }catch{/* Keep explicit INR entries usable offline. */}
    }
    const chunks=q.replace(/,\s+(?:and|then)\s+/gi,", ").split(/\s*(?:,(?!\d)|;|\n|\b(?:and then|then|and|plus|और|फिर)\b)\s*/i).filter(Boolean);
    if(chunks.length>12)return reply("Please send up to 12 entries at once.");
    const entries=[];
    for(const chunk of chunks){
      const clean=chunk.replace(datePattern,"");
      const values=[...clean.matchAll(new RegExp(amountPattern,"gi"))];
      if(values.length!==1||/-\s*₹?\s*\d/.test(clean)||/\d\s*(?:k\b|thousand|hundred|lakh)/i.test(clean)){
        if(chunks.length===1&&!values.length)break;
        return reply("I couldn’t separate every price. Try “Coffee ₹80, lunch ₹250, Uber ₹150”.");
      }
      const amount_paise=priceInPaise(values[0][1]);
      const merchant=cleanName(clean.replace(amountPattern," ").replace(/^(coffee|lunch|dinner|breakfast) at /i,""));
      if(!merchant||!amount_paise){
        if(chunks.length===1&&!merchant)return ask(q,"What was this payment for?");
        return reply("Include a name and amount for each entry.");
      }
      const kind=task==="income"||/\b(income|salary|received|earned)\b|मिले/i.test(chunk)?"income":"expense";
      const date=chunk.match(datePattern)?.[0]||addDays(localDay(),/yesterday/i.test(chunk)?-1:0);
      entries.push({merchant,amount_paise,kind,date,category:kind==="income"?"Transfers":categoryFor(chunk)});
    }
    if(entries.length)return batch(entries);
  }
  const lookup={insights:"Show insights",activity:"Show activity",categories:"Show categories",merchants:"Show merchants",savings:"Show savings history",recurring:"Show upcoming bills"};
  const result=await planTask(Object.hasOwn(lookup,task)?lookup[task]:q,options);
  if(["expense","income"].includes(result?.action?.kind))return batch([result.action]);
  if(result)return result;
  if(["receipt","xray","buy-smart","import","checks"].includes(task))return reply("Ready to review here.",null,{tool:task==="checks"?"xray":task});
  if(task==="budget")return reply("Which limit should I change? Try “Set Shopping budget to ₹5,000” or move funds below.",null,{task});
  if(task==="briefing")return rows("Today · "+money(options.summary.left)+" left this month",options.summary.categories.map(c=>c.name+" · "+money(c.spent)+" spent"));
  if(task==="settings")return reply("Try “Switch to Friendly”, “Switch to Hindi” or “Export my entries”.");
  if(task)return reply(help);
  return null;
}

// Only reviewed, typed operations are executable. Neither chat text nor model output is a URL or code.
export async function planTask(question,{data,summary,profile,purchase,task}){
  const q=tidy(question.replace(/^(?:please |can you |could you |i want to )+/i,""));
  const day=localDay();
  const {income,bills,catalog=initialCatalog}=data.overview;
  const goals=savingsGoalView(data.savingsGoals,data.savingsHistory||[]).goals;
  const entries=data.state.entries;
  const date=q.match(datePattern)?.[0]||addDays(day,/\btomorrow\b/i.test(q)?1:/\byesterday\b/i.test(q)?-1:0);
  const text=q.replace(datePattern,"");
  const value=text.match(amountPattern);
  const amount=value&&priceInPaise(value[1]);
  const name=cleanName(text.replace(amountPattern," ").replace(/\bzrps\b/gi,""));
  const read=/^(show|list|view|open|find|search|what|how|which|when|who|give me|display|check)\b/i.test(q);
  if(/^(?:join|create|start|add|new|show|list|share|settle|invite)\b/i.test(q)&&(/\bgroups?\b/i.test(q)||/^(?:join|share |settle .* in |invite)/i.test(q))){
    if(!profile)return reply("Sign in to manage shared groups.");
    const create=q.match(/^(?:create|start|add|new) (?:a |new )*group(?: called| named)? (.+)$/i);
    if(create)return review("Create shared group “"+create[1]+"”?","group",{name:create[1]});
    const join=q.match(/^join (?:group )?(?:with )?(?:code )?([\w-]{12,80})$/i);
    if(join)return review("Join the group using this invite? Members will see your name.","join",{code:join[1]});
    const account=await accountRequest("groups");
    if(account.user.id!==profile.id)throw Error("Account changed. Sign in again.");
    const group=account.groups.filter(g=>q.toLowerCase().endsWith(" "+g.name.toLowerCase()));
    if(group.length!==1)return rows("Your groups · Try “Create group Flatmates” or “Share ₹600 dinner in Flatmates”.",account.groups.map(g=>g.name));
    const detail=await accountRequest("groups/"+group[0].id);
    const gid=detail.id;
    if(/^share /i.test(q)){
      const label=tidy(q.slice(6,-detail.name.length).replace(amountPattern,"").replace(/\s+(?:in|with|to)(?: group)?\s*$/i,""));
      if(!amount||!label)return reply("Try “Share ₹600 dinner in "+detail.name+"”.");
      const members=detail.members.map(m=>m.id);
      return review("Share "+label+" · "+money(amount)+" in "+detail.name+"? You paid. Split equally with all "+members.length+" members, including you. Everyone in this group can see it.","share",{gid,label,amount,members,day});
    }
    if(/^settle /i.test(q)){
      const matches=detail.bills.flatMap(b=>b.shares.map(s=>({b,s,other:detail.members.find(m=>m.id===(b.payer===profile.id?s.uid:b.payer))})))
        .filter(({b,s,other})=>!s.settled&&s.amount>0&&[s.uid,b.payer].includes(profile.id)&&q.toLowerCase().includes(b.label.toLowerCase())&&
          (q.toLowerCase().includes(other.username.split(" · ")[0].toLowerCase())||detail.members.length===2));
      if(matches.length!==1)return reply("Specify one unsettled bill and member, e.g. “Settle dinner with Sam in "+detail.name+"”.");
      const [{b,s,other}]=matches;
      return review("Mark "+money(s.amount)+" for "+b.label+" with "+other.username+" in "+detail.name+" settled? This records a settlement. No money moves.","settle",{gid,bid:b.id,uid:s.uid});
    }
    if(/^invite/i.test(q)&&detail.invite)return review("Reveal the invite code for "+detail.name+" in this chat?","invite",{gid});
    return rows(detail.name+" · Net balances",detail.members.map(m=>m.username+" · "+money(detail.balances[m.id])));
  }
  if(/^export\b/i.test(q))return review(/json|workspace/i.test(q)?"Download a JSON copy of this workspace, including chats?":"Download all entries as CSV?","export",{json:/json|workspace/i.test(q)});
  if(/^rename (?:merchant )?.+ to /i.test(q)){
    const [,from,to]=q.match(/^rename (?:merchant )?(.+) to (.+)$/i);
    const ids=entries.filter(e=>same(e.merchant,from)).map(e=>e.id);
    if(!ids.length||to.length>100)return reply("Check the merchant name.");
    return review("Rename "+from+" to "+to+" on "+ids.length+" expenses?","rename",{from,to,ids});
  }
  const category=q.match(/^(create|add|hide|unhide|restore) (?:a )?category (.+?)(?: under (.+))?$/i);
  if(category){
    const [,verb,label,parent]=category;
    const row=unique(catalog.filter(c=>c.kind==="expense"),label);
    if(/create|add/i.test(verb)){
      const root=categories.find(c=>same(c,parent||"Shopping"));
      if(row||!root||label.length>60)return reply("Use a new category name under "+categories.join(", ")+".");
      return review("Create "+label+" under "+root+"?","category",{label,parent:root});
    }
    if(!row)return reply("Which existing spending category?");
    return review(verb+" "+label+"? Existing entries stay intact.","visibility",{target:row.id,hidden:same(verb,"hide")});
  }
  if(/^(pay |skip |undo |cancel |mark .+ (paid|skipped|cancelled)$)/i.test(q)){
    const label=tidy(q.replace(/^(pay|skip|undo|cancel|mark) (?:the )?(?:bill )?/i,"").replace(/ (?:as )?(paid|skipped|cancelled)$/i,"").replace(/ bill$/i,""));
    const bill=unique(bills,label);
    if(!bill)return rows("Choose one bill by its exact name.",bills.map(b=>b.name+" · "+money(b.amount_paise)));
    const operation=/^undo/i.test(q)?"undo":/skip/i.test(q)?"skip":/cancel/i.test(q)?"cancelled":"pay";
    if(operation==="cancelled"&&bill.kind!=="trial")return reply("Only trials can be cancelled here. Say “Skip "+bill.name+"” to skip this bill.");
    if(operation!=="undo"&&(bill.paid||bill.resolution))return reply("That bill is already resolved.");
    return review(bill.name+" · "+money(bill.amount_paise)+" · "+(operation==="pay"?"record as paid and add one expense? No money will be sent.":operation==="undo"?"undo resolution and remove its generated expense?":operation+"?"),"resolve",{bill,operation,day});
  }
  if(/^settle /i.test(q)){
    const matches=(data.splits||[]).flatMap(split=>split.shares.map(share=>({split,share}))).filter(({share})=>!share.settledAt&&same(share.name,q.slice(7)));
    if(matches.length!==1)return reply("Name one person with a single outstanding share.");
    const [{split,share}]=matches;
    return review("Mark "+share.name+"’s "+money(share.amount_paise)+" share settled?","settleLocal",{split:split.id,share:share.id});
  }
  if(/^(split|divide)\b/i.test(q)||task==="split"){
    const countPattern=/\b(?:among|between|for|into|by)\s+(\d+)\b/i;
    const count=Number(q.match(countPattern)?.[1]);
    const total=priceInPaise(q.replace(countPattern,"").match(amountPattern)?.[1]||"");
    const names=q.split(/\bwith\b/i)[1]?.split(/,|\band\b/i).map(tidy).filter(Boolean);
    if(!total)return ask(q,"What is the total bill in rupees?");
    if(!names&&(!Number.isInteger(count)||count<2||count>50))return reply("Try “Split ₹600 among 3” or “Split ₹600 with Sam and Priya”. Include yourself in the count.");
    const result=await api("split/calculate",{amount_paise:total,names:["You",...(names||Array.from({length:count-1},(_,i)=>"Person "+(i+2)))]});
    return review("Track this private split? You paid "+money(total)+".\n"+result.people.map(p=>p.name+" · "+money(p.amount_paise)).join("\n"),"split",{people:result.people});
  }
  if(/^(?:log |add |record )?(?:bank )?sms\b/i.test(q)||/\bdebited\b/i.test(q)){
    const draft=await api("ledger/parse-sms",{text:q});
    return review("Record "+money(draft.amount_paise)+" at "+draft.merchant+" · "+draft.category+" · "+day+"?","expense",{...draft,date:day});
  }
  if(/^log it$|^(?:i bought|i purchased|add|record|log) (?:it|that|this)(?: as an? expense)?$/i.test(q)&&purchase?.price){
    return review("Add "+purchase.item+" · "+money(purchase.price)+" to Shopping on "+day+"?","expense",{date:day,merchant:purchase.item,amount_paise:purchase.price,category:"Shopping"});
  }
  if(!read&&!/[?？]$/.test(question.trim())&&!/^(?:(?:so|then|but)[ ,]+)?(?:did|do|does|would|could|should|will|have|has|can|am|is|are)\b/i.test(q)){
    const kind=/\bgoal\b/i.test(q)?"goal":/\b(bill|subscription|trial|recurring|remind)\b/i.test(q)?"bill":
      /\b(income|salary|received|earned)\b/i.test(q)?"income":
      /^(?:i )?(?:spent|paid|bought|purchased|log|add|record)\b/i.test(q)&&!/\b(category|group|budget|receipt)\b/i.test(q)?"expense":
      ({expense:"expense",income:"income",bills:"bill",goals:"goal",add:"expense"})[task];
    if(kind){
      if(!amount)return ask(q.replace(/\bzrps\b/gi,"").trim(),"How much in rupees?");
      if(!name)return ask(q,"What name should I use for this "+kind+"?");
      if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||isNaN(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)return reply("Use a valid date like 2026-12-31.");
      if(["expense","income"].includes(kind)&&date>day)return reply("Use today or an earlier date for a completed entry.");
      const category=kind==="income"?"Transfers":kind==="bill"?"Bills":categoryFor(q);
      const draft=await api("ledger/entry",{merchant:name,amount:decimal(amount),category});
      const due=kind==="goal"&&!datePattern.test(q)?null:date;
      return review("Save "+kind+" · "+name+" · "+money(amount)+(kind==="expense"?" · "+category:"")+(due?" · "+due:"")+"?",kind,{...draft,date:due,trial:/\btrial\b/i.test(q)});
    }
  }
  if(read||task){
    if(/who owes|outstanding shares/i.test(q))return rows("Unpaid shares",(data.splits||[]).flatMap(s=>s.shares.filter(x=>!x.settledAt).map(x=>x.name+" · "+money(x.amount_paise))));
    if(/\bgoals?\b/i.test(q))return rows("Savings goals",goals.map(g=>g.name+" · "+money(g.progress)+" / "+money(g.target_paise)));
    if(/income|salary/i.test(q))return rows("Income",income.map(i=>i.name+" · "+money(i.amount_paise)+" · "+i.date));
    if(/bills?|recurring|subscriptions?|inbox/i.test(q))return rows("Upcoming bills",bills.filter(b=>!b.resolution&&!b.paid).map(b=>b.name+" · "+money(b.amount_paise)+" · "+b.date));
    if(/categor|insights|dashboard|home|analytics|budgets/i.test(q))return rows("Remaining · "+money(summary.left),summary.categories.map(c=>c.name+" · "+money(c.remaining_paise)));
    if(/merchants/i.test(q))return rows("Merchants",[...new Set(entries.map(e=>e.merchant))]);
    if(/activity|transactions|entries|expenses|^find |^search /i.test(q)&&!/^how much/i.test(q)){
      const term=/^(find|search) /i.test(q)?q.replace(/^(find|search) (for )?/i,"").toLowerCase():"";
      return rows("Recent expenses",entries.filter(e=>e.merchant.toLowerCase().includes(term)).sort((a,b)=>b.date.localeCompare(a.date)).map(e=>e.date+" · "+e.merchant+" · "+money(e.amount_paise)));
    }
    if(/savings history/i.test(q))return rows("Savings history",(data.savingsHistory||[]).map(r=>r.id+" · "+money(-r.delta_paise)));
    if(/help|tools/i.test(q))return reply(help);
  }
  return null;
}


export async function applyTask(data,turn,profile){
  const a=turn.answer.action,id=turn.id;
  const {state,overview}=data;
  const {bills,income,catalog=initialCatalog}=overview;
  const stale=()=>{throw Error("That record changed. Ask again for a fresh review.")};
  switch(a.kind){
    case "batch":{
      const rows=a.entries;
      if(!rows.length||rows.length>12)throw Error("Review up to 12 entries.");
      const incoming=[],outgoing=[];
      for(const [index,row] of rows.entries()){
        if(!["expense","income"].includes(row.kind)||!row.merchant?.trim()||row.merchant.length>100||
           !Number.isSafeInteger(row.amount_paise)||row.amount_paise<=0||row.amount_paise>1e12||
           !categories.includes(row.category)||!row.date||row.date>localDay()||isNaN(Date.parse(row.date))||
           new Date(row.date).toISOString().slice(0,10)!==row.date)throw Error("Check each name, amount, category and date.");
        if(row.receipt&&row.receipt.total_paise!==row.amount_paise)throw Error("Keep the verified receipt total.");
        const entry={...row,id:id+"-"+index,captureSource:row.receipt?"receipt":"assistant",merchant:row.merchant.trim()};
        if(row.kind==="income")incoming.push({...entry,name:entry.merchant});
        else outgoing.push(entry);
      }
      return {...data,state:{...state,entries:[...state.entries,...outgoing]},overview:{...overview,income:[...incoming,...income]}};
    }
    case "expense":
    case "income":{
      const draft=await api("ledger/entry",{merchant:a.merchant,amount:decimal(a.amount_paise),category:a.category});
      const row={...draft,id,date:a.date,kind:a.kind,captureSource:"assistant"};
      if(a.kind==="income")return {...data,overview:{...overview,income:[{...row,name:a.merchant},...income]}};
      return {...data,state:{...state,entries:[...state.entries,row]}};
    }
    case "bill":return {...data,overview:{...overview,bills:[{id,name:a.merchant,kind:a.trial?"trial":"bill",date:a.date,amount_paise:a.amount_paise},...bills]}};
    case "goal":return {...data,savingsGoals:changeSavingsGoals(data.savingsGoals,data.savingsHistory||[],{type:"create",goal:{id,name:a.merchant,target_paise:a.amount_paise,target_date:a.date}})};
    case "resolve":{
      if(JSON.stringify(bills.find(b=>b.id===a.bill.id))!==JSON.stringify(a.bill))stale();
      const change=billTransition(bills,state.entries,a.bill.id,a.operation,a.day);
      return {...data,state:{...state,entries:change.entries},overview:{...overview,bills:change.bills}};
    }
    case "split":return {...data,splits:trackShares(data.splits||[],{id,expenseId:null,label:"Bill split",people:a.people,payer:0})};
    case "settleLocal":{
      const before=data.splits||[];
      const splits=changeSettlement(before,a.split,a.share,null,new Date().toISOString());
      if(before===splits)stale();
      return {...data,splits};
    }
    case "rename":{
      if(state.entries.filter(e=>a.ids.includes(e.id)&&same(e.merchant,a.from)).length!==a.ids.length)stale();
      return {...data,state:{...state,entries:state.entries.map(e=>a.ids.includes(e.id)?{...e,merchant:a.to}:e)}};
    }
    case "category":{
      if(catalog.some(row=>same(row.label,a.label)))stale();
      return {...data,overview:{...overview,catalog:[...catalog,{id,label:a.label,parent:a.parent,root:false,kind:"expense",custom:true}]}};
    }
    case "visibility":{
      const next=catalog.map(row=>row.id===a.target?{...row,hidden:a.hidden}:row);
      if(!availableCategories(next,"expense").length)throw Error("Keep one spending category visible.");
      return {...data,overview:{...overview,catalog:next}};
    }
    case "export":
      if(a.json)exportWorkspace(data);
      else exportActivity([...state.entries,...income.map(row=>({...row,income:true}))]);
      return data;
    case "join":case "group":case "share":case "settle":case "invite":{
      if(!profile||(await accountRequest("account/me")).id!==profile.id)stale();
      if(a.kind==="join")await accountRequest("join",{code:a.code});
      if(a.kind==="group")await accountRequest("groups",{name:a.name});
      if(a.kind==="share")await accountRequest("groups/"+a.gid+"/bills",{id,label:a.label,amount:a.amount,day:a.day,members:a.members});
      if(a.kind==="settle")await accountRequest("groups/"+a.gid+"/bills/"+a.bid+"/shares/"+a.uid,{settled:true});
      if(a.kind==="invite"){
        const group=await accountRequest("groups/"+a.gid);
        if(!group.invite)stale();
        turn.result=group.invite;
      }
      return data;
    }
    default:throw Error("Unsupported action.");
  }
}
