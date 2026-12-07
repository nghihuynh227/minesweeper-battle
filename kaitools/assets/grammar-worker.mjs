import {LocalLinter, SuggestionKind} from './harper/index.js';
import {slimBinary} from './harper/slimBinary.js';
import {protectedRanges,editingHints} from './rewrite-rules.mjs';
const linter=new LocalLinter({binary:slimBinary});
let dialect=0;
let queue=Promise.resolve();
self.onmessage=({data})=>{
  queue=queue.then(async()=>{
    const {id,text,d}=data;
    let lints=[];
    try{
      if(d!==dialect){await linter.setDialect(d);dialect=d}
      lints=await linter.lint(text,{language:'plaintext'});
      const units=[0]; let offset=0;
      for(const c of text){offset+=c.length;units.push(offset)}
      const issues=editingHints(text), ranges=protectedRanges(text);
      for(const lint of lints.slice(0,120)){
        const span=lint.span(), rawStart=span.start,rawEnd=span.end, problem=lint.get_problem_text();
        span.free();
        const cpStart=units[rawStart],cpEnd=units[rawEnd];
        const cp=cpStart!==undefined&&cpEnd!==undefined&&text.slice(cpStart,cpEnd)===problem;
        const utf16=text.slice(rawStart,rawEnd)===problem;
        if(!cp&&!utf16)continue;
        const start=cp?cpStart:rawStart,end=cp?cpEnd:rawEnd;
        if(ranges.some(([a,b])=>start<b&&end>a)||issues.some(i=>start<i.end&&end>i.start))continue;
        const suggestions=lint.suggestions();
        try{
          issues.push({start,end,problem,kind:lint.lint_kind(),category:lint.lint_kind_pretty(),message:lint.message(),
            suggestions:suggestions.slice(0,3).map(s=>{
              const kind=s.kind(),replacement=s.get_replacement_text();
              return {replacement,append:kind===SuggestionKind.InsertAfter};
            }),count:suggestions.length});
        }finally{for(const s of suggestions)s.free()}
      }
      // A short domain-specific supplement for clear subject/verb agreement.
      const agreement=[[/\b(?:these|those|the (?:results|files|tests|cases|changes|issues|errors|logs|numbers|values|reports)) (is|was|has|does)\b/gi,{is:'are',was:'were',has:'have',does:'do'}],
        [/\b(?:the (?:result|file|test|case|change|issue|error|log|number|value|report)) (are|were|have|do)\b/gi,{are:'is',were:'was',have:'has',do:'does'}]];
      for(const [re,replacements] of agreement){
        for(const match of text.matchAll(re)){
          if(issues.length>=120)break;
          const problem=match[1],end=match.index+match[0].length,start=end-problem.length;
          if(ranges.some(([a,b])=>start<b&&end>a)||issues.some(l=>start<l.end&&end>l.start))continue;
          issues.push({start,end,problem,kind:'Grammar',category:'Grammar',message:'Make the verb agree with its subject.',
            suggestions:[{replacement:replacements[problem.toLowerCase()],append:false}],count:1});
        }
      }
      self.postMessage({id,issues,limit:lints.length>120});
    }catch{self.postMessage({id,error:'The grammar engine could not load or check the text. Try again or use a recent browser.'})}
    finally{for(const lint of lints)lint.free()}
  });
};
