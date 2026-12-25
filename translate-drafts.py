"""Create offline draft translations of public BikeLogger UI strings for review."""
import sys,json,re
import ctranslate2 as ct
import sentencepiece as sp
from huggingface_hub import snapshot_download
tag=sys.argv[1]
lang='tl' if tag=='fil-PH' else tag.split('-')[0]
path=snapshot_download('zenoverflow/madlad400-3b-mt-int8-float32',revision='1fc4bdce0fd3e9c169cfaecfd1bf17a3f9f1a3a1',allow_patterns=['model.bin','config.json','shared_vocabulary.json','spiece.model'])
model=ct.Translator(path,device='cpu',compute_type='int8',intra_threads=4)
tokenizer=sp.SentencePieceProcessor(model_file=path+'/spiece.model')
def table(t):
    with open('locales/'+t+'.json') as f:return json.load(f)['table']
en=table('en-US')
local=table(tag)
draft={}
chunks={}
for i,(key,s) in enumerate(en.items()):
    if local[key] is not None:continue
    if not s:raise ValueError(key)
    chunks[i]=re.split(r'(?<=[.!?]) +',s) if len(s)>160 else [s]
texts=list(dict.fromkeys(part for parts in chunks.values() for part in parts))
def encode(t):return tokenizer.encode('<2'+lang+'> '+t,out_type=str)+['</s>']
texts.sort(key=lambda s:len(encode(s)))
results={}
for a in range(0,len(texts),48):
    batch=texts[a:a+48]
    seq=[encode(s) for s in batch]
    output=model.translate_batch(seq,beam_size=2,max_decoding_length=max(map(len,seq))*3+12,no_repeat_ngram_size=4)
    for s,r in zip(batch,output):results[s]=tokenizer.decode(r.hypotheses[0]).strip()
    print('Translated',len(results),'of',len(texts))
for k,parts in chunks.items():
    draft[k]=' '.join(results[s] for s in parts)
    print('DRAFT',k,json.dumps(draft[k],ensure_ascii=False))
with open('draft.json','w') as f:json.dump(draft,f,ensure_ascii=False)
