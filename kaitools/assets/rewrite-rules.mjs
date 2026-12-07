// Keep replacements small and meaning-preserving. This is a style editor,
// not a generative model or a source of new facts.
const clear=[
  ['in order to','to'],['with regard to','about'],['with respect to','about'],
  ['at this point in time','now'],['at the present time','now'],['at the moment','currently'],
  ['for the reason that','because'],['due to the fact that','because'],['in the event that','if'],
  ['on a daily basis','daily'],['on a weekly basis','weekly'],
  ['take into consideration','consider'],['keep in mind the fact that','remember that'],
  ['as a result of','because of'],['in spite of the fact that','although'],
  ['prior to','before'],['subsequent to','after'],['during the course of','during'],
  ['in the near future','soon'],['in the process of','currently'],
  ['make a decision','decide'],['make an adjustment to','adjust'],['made an adjustment to','adjusted'],
  ['carry out an investigation of','investigate'],['carried out an investigation of','investigated'],
  ['at your earliest convenience','when you can'],
  ['return back','return'],['revert back','revert'],['repeat again','repeat'],
  ['the end result','the result'],['each and every','every'],['a total of',''],
];
const tones={
  clear:[['as per your request','as requested'],['do not hesitate to','feel free to']],
  concise:[['i would like to let you know that ',''],['i would like to inform you that ',''],
    ['i just wanted to let you know that ',''],['please note that ',''],['it is worth noting that ',''],
    ['in my opinion, i think','I think'],['i am writing in order to ask','I’m asking'],
    ['as soon as possible','as soon as you can'],['give me a call','call me'],
    ['despite the fact that','although'],['is currently in progress','is in progress']],
  professional:[['as per your request','as requested'],['just wanted to let you know that','wanted to let you know that'],
    ['i just wanted to check in','I’m following up'],['i wanna','I would like to'],['i gotta','I need to'],
    ['i am gonna','I plan to'],['we are gonna','We plan to'],
    ['can u','could you'],['could u','could you'],['thx','thank you'],
    ['thanks a lot','thank you'],['a bunch of','several'],
    ['get back to me','let me know'],['let me know when you can','please let me know when convenient'],
    ['please kindly','please'],['kindly please','please'],['kindly inform me','please let me know'],
    ['we ran into','we encountered'],['i ran into','I encountered'],
    ['i\x27ll keep you posted','I’ll keep you updated'],['we\x27ll keep you posted','We’ll keep you updated']],
};
const lineStart=/^([\t ]*(?:[-*] |\d+[.)] )?)([a-z])/gm;
const special=/https?:\/\/[^\s<>()]+|[\w.+-]+@[\w.-]+\.[a-z]{2,}|\x60[^\x60\r\n]+\x60|\b[A-Za-z]?[0-9]+(?:[._-][A-Za-z0-9]+)+\b|\b[A-Z][A-Z0-9]+-\d+\b|\btest_case[\w-]+\b/g;
const escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const upper=s=>/^[A-Z]/.test(s);
const applyCase=(s,result)=>upper(s)&&result?result[0].toUpperCase()+result.slice(1):result;
export function polish(text,tone='clear'){
  const protectedTokens=[];
  let clean=text.trim().replace(special,s=>{
    protectedTokens.push(s);return '\uE000'+(protectedTokens.length-1)+'\uE001';
  });
  for(const [from,to] of [...(tones[tone]||tones.clear),...clear]){
    const re=new RegExp('(?<![A-Za-z])'+escape(from)+(from.endsWith(' ')?'':'(?![A-Za-z])'),'gi');
    clean=clean.replace(re,s=>applyCase(s,to));
  }
  clean=clean.replace(/\b(?:please[ \t]+)+(please)\b/gi,(s,last)=>applyCase(s,last.toLowerCase())).replace(/\bi\b/g,'I').replace(/[ \t]+([,.;:!?])/g,'$1')
    .replace(/([^\S\r\n])[ \t]+/g,'$1').replace(/[ \t]+$/gm,'')
    .replace(lineStart,(_,pre,c)=>pre+c.toUpperCase())
    .replace(/\uE000(\d+)\uE001/g,(_,n)=>protectedTokens[Number(n)]);
  return clean;
}
export const protectedRanges=source=>[...source.matchAll(special)].map(x=>[x.index,x.index+x[0].length]);
export function editingHints(text){
  const ranges=protectedRanges(text), out=[];
  const push=(start,end,value,message)=>{
    if(ranges.some(([a,b])=>start<b&&end>a)||out.some(i=>start<i.end&&end>i.start))return;
    const problem=text.slice(start,end);
    out.push({start,end,problem,kind:'Grammar',category:'Grammar',message,
      suggestions:[{replacement:applyCase(problem,value),append:false}],count:1});
  };
  for(const m of text.matchAll(/\bIll(?=[ \t]+(?:prioritize|complete|finish|start|continue|check|verify|rerun|run|review|send|share|update|try|follow|let|have|be|need|do|make|take|help|look|get|call|keep|confirm|test|report|wait)\b)/g)){
    push(m.index,m.index+3,"I'll","Use the apostrophe in the contraction “I'll”.");
  }
  for(const m of text.matchAll(/\b(?:as[ \t]+)?(soon|early|quickly)[ \t]+as(?=[ \t]*[.!?]?[ \t]*\r?$)/gim)){
    push(m.index,m.index+m[0].length,'as '+m[1].toLowerCase()+' as possible','Complete the unfinished expression. If you meant a specific event, name that event instead.');
  }
  for(const m of text.matchAll(/\b(soon|early|quickly)\s+as\s+possible\b/gi)){
    if(!/\bas\s+$/i.test(text.slice(0,m.index))){
      push(m.index,m.index+m[0].length,'as '+m[1].toLowerCase()+' as possible','Add “as” at the start of this expression.');
    }
  }
  for(const m of text.matchAll(/\b(?:regression\s+(?:cycle|suite|tests?)|test\s+(?:cycle|suite|run))\s+(on\s+(?:with|using))\s+(?:(?:the|a|an|our|this|that|your)\s+)?(?:[a-z0-9._-]+\s+){0,3}(?:build|release|version|firmware)\b/gi)){
    const start=m.index+m[0].toLowerCase().indexOf(m[1].toLowerCase());
    push(start,start+m[1].length,'using','“On” has no target here. Remove it, or name the system you tested on.');
  }
  return out;
}
export function mayBeUnfinished(text){
  const ranges=protectedRanges(text);
  return [...text.matchAll(/\bas[ \t]+soon[ \t]+as[ \t]+(?:the|an?|this|that|our|your)(?=[ \t]*[.!?]?[ \t]*\r?$)/gim)]
    .some(x=>!ranges.some(([a,b])=>x.index<b&&x.index+x[0].length>a));
}
export function fixesForRewrite(source,issues){
  const changes=[], ranges=protectedRanges(source);
  for(const issue of issues){
    if(issue.count!==1 || (issue.suggestions.length!==1) || !/grammar|punctuation|capitalization|formatting|repetition|typo/i.test(issue.kind+' '+issue.category))continue;
    const {start,end}=issue;
    if(start===end||/\d|[\n\r]/.test(issue.problem)||ranges.some(([a,b])=>start<b&&end>a))continue;
    const suggestion=issue.suggestions[0];
    changes.push({start,end,value:(suggestion.append?issue.problem:'')+suggestion.replacement});
  }
  let cursor=source.length, result=source;
  for(const change of changes.sort((a,b)=>b.start-a.start)){
    if(change.end>cursor)continue;
    result=result.slice(0,change.start)+change.value+result.slice(change.end);
    cursor=change.start;
  }
  return result;
}
export function keepsIdentifiers(before,after){
  const extract=s=>[...s.matchAll(special)].map(x=>x[0]).sort().join('\u0000');
  const numbers=s=>(s.match(/\d+(?:[.,]\d+)?/g)||[]).sort().join('\u0000');
  return extract(before)===extract(after)&&numbers(before)===numbers(after);
}
