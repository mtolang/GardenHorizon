import { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import {
  View, Text, Image, ScrollView, TouchableOpacity, StyleSheet,
  StatusBar, TextInput, Modal, Animated, Dimensions,
  GestureResponderEvent, Linking, ActivityIndicator, Platform, KeyboardAvoidingView
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Print from 'expo-print';
import { supabase } from '../../lib/supabase';
import * as Sharing from 'expo-sharing';

const SW = Dimensions.get('window').width;
const SH = Dimensions.get('window').height;

const STORAGE_KEY = '@garden_training_data_v2';
const GEMINI_KEY = 'AIzaSyDehZx6BQ9g4EUdNuHGzlFfKwYI99PGsXY'; // replace with your Gemini API key
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${GEMINI_KEY}`;
const GH_SYSTEM_PROMPT = `You are a helpful in-game assistant for the Roblox game "Garden Horizons". You ONLY answer questions about Garden Horizons: crops, mutations, prices, rarities, weather events, farming strategies, the calculator, ML model, and related game mechanics. If a question is not about Garden Horizons, respond with: "I can only help with Garden Horizons topics! Ask me about crops, mutations, prices, or farming strategies." Be concise and friendly.`;
type ChatMsg = { role: 'user' | 'model'; text: string; };

// ─── SUPABASE ROW HELPERS ─────────────────────────────────────────────────────
const entryToRow = (e: TrainingEntry) => ({
  id: e.id, name: e.name,
  base_price: e.basePrice, base_weight: e.baseWeight, actual_weight: e.actualWeight,
  rarity_tier: e.rarityTier, mutation_sum: e.mutationSum, variant_mult: e.variantMult,
  actual_price: e.actualPrice,
  mutation_names: e.mutationNames ?? [],
});
const rowToEntry = (r: any): TrainingEntry => ({
  id: r.id, name: r.name,
  basePrice: r.base_price, baseWeight: r.base_weight, actualWeight: r.actual_weight,
  rarityTier: r.rarity_tier, mutationSum: r.mutation_sum, variantMult: r.variant_mult,
  actualPrice: r.actual_price,
  mutationNames: r.mutation_names ?? [],
});

// ─── TYPES ────────────────────────────────────────────────────────────────────
type TrainingEntry = {
  id: string; name: string;
  basePrice: number; baseWeight: number; actualWeight: number;
  rarityTier: number; mutationSum: number; variantMult: number; actualPrice: number;
  mutationNames?: string[];  // individual mutation names that make up mutationSum
};
type YtVideo = { id: string; title: string; channel: string; thumb: string; publishedAt: string };

// ─── TRAINING DATA ─────────────────────────────────────────────────────────────
const DEFAULT_TRAINING: TrainingEntry[] = [
  { id:'1',  name:'🌾 Wheat',       basePrice:7200,  baseWeight:0.03, actualWeight:0.06, rarityTier:4, mutationSum:5.9,  variantMult:3.0, actualPrice:355169  },
  { id:'2',  name:'🍒 Cherry',      basePrice:8000,  baseWeight:0.01, actualWeight:0.02, rarityTier:5, mutationSum:2.4,  variantMult:6.0, actualPrice:281243  },
  { id:'3',  name:'🍎 Apple',       basePrice:270,   baseWeight:0.19, actualWeight:0.70, rarityTier:3, mutationSum:9.5,  variantMult:3.0, actualPrice:70574   },
  { id:'4',  name:'🍌 Banana',      basePrice:750,   baseWeight:0.12, actualWeight:0.14, rarityTier:4, mutationSum:6.9,  variantMult:3.0, actualPrice:16065   },
  { id:'5',  name:'🥔 Potato',      basePrice:1500,  baseWeight:0.17, actualWeight:0.18, rarityTier:4, mutationSum:6.3,  variantMult:3.0, actualPrice:26444   },
  { id:'6',  name:'🫑 Bell Pepper', basePrice:50,    baseWeight:0.14, actualWeight:0.20, rarityTier:2, mutationSum:14.4, variantMult:3.0, actualPrice:15085   },
  { id:'7',  name:'🍎 Apple',       basePrice:270,   baseWeight:0.19, actualWeight:0.62, rarityTier:3, mutationSum:12.2, variantMult:3.0, actualPrice:88030   },
  { id:'8',  name:'🫑 Bell Pepper', basePrice:50,    baseWeight:0.14, actualWeight:0.10, rarityTier:2, mutationSum:3.0,  variantMult:3.0, actualPrice:168     },
  { id:'9',  name:'🌾 Wheat',       basePrice:7200,  baseWeight:0.03, actualWeight:0.09, rarityTier:4, mutationSum:13.7, variantMult:3.0, actualPrice:2086318 },
  { id:'10', name:'🥔 Potato',      basePrice:1500,  baseWeight:0.17, actualWeight:0.21, rarityTier:4, mutationSum:14.0, variantMult:3.0, actualPrice:73338   },
  { id:'11', name:'🥬 Cabbage',     basePrice:60000, baseWeight:1.10, actualWeight:1.47, rarityTier:5, mutationSum:9.2,  variantMult:3.0, actualPrice:2339761 },
  { id:'12', name:'🍒 Cherry',      basePrice:8000,  baseWeight:0.01, actualWeight:0.02, rarityTier:5, mutationSum:5.7,  variantMult:3.0, actualPrice:582001  },
  // ── New entries ──
  { id:'13', name:'🍓 Strawberry',   basePrice:32,    baseWeight:0.02, actualWeight:0.02, rarityTier:2, mutationSum:7.0,  variantMult:3.0, actualPrice:352     },
  { id:'14', name:'🍄 Mushroom',     basePrice:40,    baseWeight:0.03, actualWeight:0.05, rarityTier:2, mutationSum:8.2,  variantMult:3.0, actualPrice:1421    },
  { id:'15', name:'🍅 Tomato',       basePrice:60,    baseWeight:0.15, actualWeight:0.15, rarityTier:3, mutationSum:12.2, variantMult:3.0, actualPrice:3881    },
  { id:'16', name:'🌽 Corn',         basePrice:15,    baseWeight:0.18, actualWeight:0.10, rarityTier:1, mutationSum:7.5,  variantMult:6.0, actualPrice:588     },
  { id:'17', name:'🫐 Goldenberry',  basePrice:65,    baseWeight:0.02, actualWeight:0.01, rarityTier:2, mutationSum:13.5, variantMult:6.0, actualPrice:2306    },
  { id:'18', name:'🫑 Bell Pepper',  basePrice:50,    baseWeight:0.14, actualWeight:0.20, rarityTier:2, mutationSum:15.9, variantMult:3.0, actualPrice:3677    },
  { id:'19', name:'🍌 Banana',       basePrice:750,   baseWeight:0.12, actualWeight:0.29, rarityTier:4, mutationSum:16.3, variantMult:3.0, actualPrice:184840  },
  { id:'20', name:'🍎 Apple',        basePrice:270,   baseWeight:0.19, actualWeight:0.53, rarityTier:3, mutationSum:16.5, variantMult:6.0, actualPrice:176909  },
  { id:'21', name:'🌹 Rose',         basePrice:320,   baseWeight:0.04, actualWeight:0.03, rarityTier:3, mutationSum:14.7, variantMult:3.0, actualPrice:5929    },
  { id:'22', name:'🥔 Potato',       basePrice:1500,  baseWeight:0.17, actualWeight:0.26, rarityTier:4, mutationSum:18.2, variantMult:3.0, actualPrice:144820  },
  { id:'23', name:'🌾 Wheat',        basePrice:7200,  baseWeight:0.03, actualWeight:0.08, rarityTier:4, mutationSum:15.7, variantMult:6.0, actualPrice:3795356 },
  { id:'24', name:'🥬 Cabbage',      basePrice:60000, baseWeight:1.10, actualWeight:1.52, rarityTier:5, mutationSum:13.4, variantMult:6.0, actualPrice:6503612 },
  { id:'25', name:'🍒 Cherry',       basePrice:8000,  baseWeight:0.01, actualWeight:0.03, rarityTier:5, mutationSum:9.4,  variantMult:3.0, actualPrice:1183184 },
  { id:'26', name:'🫐 Plum',         basePrice:1000,  baseWeight:0.07, actualWeight:0.09, rarityTier:4, mutationSum:20.7, variantMult:3.0, actualPrice:79309   },
];

// ─── ML MODEL ─────────────────────────────────────────────────────────────────
function extractFeatures(bp:number,bw:number,aw:number,rt:number,ms:number,vm:number):number[]{
  const wr=aw/bw, mt=1+ms;
  return [Math.log(bp),Math.log(wr),Math.log(mt),Math.log(vm),Math.log(rt),Math.log(wr)*Math.log(rt)];
}
function trainModel(data:TrainingEntry[]):number[]{
  let w=[0,1,1,1,1,0.5,0.5];
  if(!data.length) return w;
  const pts=data.map(d=>({
    f:extractFeatures(d.basePrice,d.baseWeight,d.actualWeight,d.rarityTier,d.mutationSum,d.variantMult),
    lp:Math.log(d.actualPrice)
  }));
  for(let i=0;i<50000;i++){
    const g=new Array(7).fill(0);
    for(const p of pts){
      const e=w[0]+p.f.reduce((s,f,j)=>s+w[j+1]*f,0)-p.lp;
      g[0]+=e; p.f.forEach((f,j)=>{g[j+1]+=e*f;});
    }
    for(let j=0;j<7;j++) w[j]-=0.01*g[j]/pts.length;
  }
  return w;
}
function predict(w:number[],bp:number,bw:number,aw:number,rt:number,ms:number,vm:number):number{
  const f=extractFeatures(bp,bw,aw,rt,ms,vm);
  return Math.exp(w[0]+f.reduce((s,v,i)=>s+w[i+1]*v,0));
}

// ─── CROPS ────────────────────────────────────────────────────────────────────
const CROPS = [
  {name:'Carrot',       basePrice:28,    baseWeight:0.07, emoji:'🥕', rarity:'Common',    rarityTier:1, tba:false},
  {name:'Corn',         basePrice:15,    baseWeight:0.18, emoji:'🌽', rarity:'Common',    rarityTier:1, tba:false},
  {name:'Sunpetal',     basePrice:60,    baseWeight:0.04, emoji:'🌻', rarity:'Common',    rarityTier:1, tba:false},
  {name:'Dandelion',    basePrice:45,    baseWeight:0.03, emoji:'🌼', rarity:'Common',    rarityTier:1, tba:false},
  {name:'Onion',        basePrice:300,   baseWeight:0.15, emoji:'🧅', rarity:'Uncommon',  rarityTier:2, tba:false},
  {name:'Mushroom',     basePrice:40,    baseWeight:0.03, emoji:'🍄', rarity:'Uncommon',  rarityTier:2, tba:false},
  {name:'Strawberry',   basePrice:32,    baseWeight:0.02, emoji:'🍓', rarity:'Uncommon',  rarityTier:2, tba:false},
  {name:'Goldenberry',  basePrice:65,    baseWeight:0.02, emoji:'🫐', rarity:'Uncommon',  rarityTier:2, tba:false},
  {name:'Bell Pepper',  basePrice:50,    baseWeight:0.14, emoji:'🫑', rarity:'Uncommon',  rarityTier:2, tba:false},
  {name:'Beetroot',     basePrice:2000,  baseWeight:0.09, emoji:'🟣', rarity:'Rare',      rarityTier:3, tba:false},
  {name:'Tomato',       basePrice:60,    baseWeight:0.15, emoji:'🍅', rarity:'Rare',      rarityTier:3, tba:false},
  {name:'Rose',         basePrice:320,   baseWeight:0.04, emoji:'🌹', rarity:'Rare',      rarityTier:3, tba:false},
  {name:'Apple',        basePrice:270,   baseWeight:0.19, emoji:'🍎', rarity:'Rare',      rarityTier:3, tba:false},
  {name:'Amberpine',    basePrice:400,   baseWeight:0.08, emoji:'🌲', rarity:'Rare',      rarityTier:3, tba:false},
  {name:'Birch',        basePrice:500,   baseWeight:0.06, emoji:'🪵', rarity:'Rare',      rarityTier:3, tba:false},
  {name:'Wheat',        basePrice:7200,  baseWeight:0.03, emoji:'🌾', rarity:'Epic',      rarityTier:4, tba:false},
  {name:'Banana',       basePrice:750,   baseWeight:0.12, emoji:'🍌', rarity:'Epic',      rarityTier:4, tba:false},
  {name:'Potato',       basePrice:1500,  baseWeight:0.17, emoji:'🥔', rarity:'Epic',      rarityTier:4, tba:false},
  {name:'Plum',         basePrice:1000,  baseWeight:0.07, emoji:'🫐', rarity:'Epic',      rarityTier:4, tba:false},
  {name:'Emberwood',    basePrice:2200,  baseWeight:0.15, emoji:'🔥', rarity:'Epic',      rarityTier:4, tba:true },
  {name:'Orange',       basePrice:1400,  baseWeight:0.20, emoji:'🍊', rarity:'Epic',      rarityTier:4, tba:false},
  {name:'Pomegranate',  basePrice:0,     baseWeight:0.28, emoji:'🍇', rarity:'Epic',      rarityTier:4, tba:true },
  {name:'Cabbage',      basePrice:60000, baseWeight:1.10, emoji:'🥬', rarity:'Legendary', rarityTier:5, tba:false},
  {name:'Cherry',       basePrice:8000,  baseWeight:0.01, emoji:'🍒', rarity:'Legendary', rarityTier:5, tba:false},
  {name:'Dawn Blossom', basePrice:12000, baseWeight:0.12, emoji:'🌸', rarity:'Legendary', rarityTier:5, tba:false},
  {name:'Dawn Fruit',   basePrice:600,   baseWeight:0.06, emoji:'🍑', rarity:'Legendary', rarityTier:5, tba:false},
  {name:'Olive',        basePrice:0,     baseWeight:0.06, emoji:'🫒', rarity:'Legendary', rarityTier:5, tba:true },
];

const MUTATIONS = [
  {id:'foggy',      name:'Foggy',      value:1.2, rarity:'Common',    weather:'🌫️', trigger:'Fog',          isCombo:false, blocks:['mossy'],            requires:[] as string[], consumes:[] as string[], desc:'Gentle mist mutation.'},
  {id:'flooded',    name:'Flooded',    value:1.8, rarity:'Common',    weather:'🌧️', trigger:'Rain',         isCombo:false, blocks:['soaked','muddy'],   requires:[] as string[], consumes:[] as string[], desc:'Plants get waterlogged.'},
  {id:'soaked',     name:'Soaked',     value:1.2, rarity:'Common',    weather:'🌧️', trigger:'Rain',         isCombo:false, blocks:['flooded','frostbit'],requires:[] as string[], consumes:[] as string[], desc:'Cannot be with Flooded.'},
  {id:'chilled',    name:'Chilled',    value:1.5, rarity:'Common',    weather:'❄️',  trigger:'Snow',         isCombo:false, blocks:['mossy'],            requires:[] as string[], consumes:[] as string[], desc:'Cold air chills crops.'},
  {id:'snowy',      name:'Snowy',      value:2.0, rarity:'Uncommon',  weather:'🌨️', trigger:'Snow',         isCombo:false, blocks:['frostbit'],         requires:[] as string[], consumes:[] as string[], desc:'White frost. 2× multiplier.'},
  {id:'sandy',      name:'Sandy',      value:2.5, rarity:'Uncommon',  weather:'🌪️', trigger:'Sandstorm',    isCombo:false, blocks:['muddy'],            requires:[] as string[], consumes:[] as string[], desc:'2.5× from Sandstorm.'},
  {id:'frostbit',   name:'Frostbit',   value:3.5, rarity:'Rare',      weather:'🌧️❄️',trigger:'Rain+Snow',  isCombo:true,  blocks:['soaked','snowy'],   requires:['soaked','snowy'],   consumes:['soaked','snowy'],   desc:'Requires Soaked+Snowy.'},
  {id:'mossy',      name:'Mossy',      value:3.5, rarity:'Rare',      weather:'🌫️❄️',trigger:'Fog+Snow',   isCombo:true,  blocks:['foggy','chilled'],  requires:['foggy','chilled'],  consumes:['foggy','chilled'],  desc:'Requires Foggy+Chilled.'},
  {id:'shocked',    name:'Shocked',    value:4.5, rarity:'Very Rare', weather:'⚡',  trigger:'Thunderstorm', isCombo:false, blocks:[],                   requires:[] as string[], consumes:[] as string[], desc:'4.5× from Thunderstorm.'},
  {id:'muddy',      name:'Muddy',      value:5.0, rarity:'Very Rare', weather:'🌧️🌪️',trigger:'Rain+Storm', isCombo:true,  blocks:['flooded','sandy'],  requires:['flooded','sandy'],  consumes:['flooded','sandy'],  desc:'Requires Flooded+Sandy.'},
  {id:'starstruck', name:'Starstruck', value:6.5, rarity:'Extreme',   weather:'🌠',  trigger:'Starfall',     isCombo:false, blocks:[],                   requires:[] as string[], consumes:[] as string[], desc:'6.5× from rare Starfall.'},
];

const COLOR_VARIANTS = [
  {id:'none',    name:'None',    value:1,    mult:false, emoji:'⬜'},
  {id:'silver',  name:'Silver',  value:2,    mult:true,  emoji:'🩶'},
  {id:'gold',    name:'Gold',    value:5,    mult:true,  emoji:'🌟'},
  {id:'rainbow', name:'Rainbow', value:null, mult:true,  emoji:'🌈'},
];

const MUT_C:Record<string,string>={Common:'#4caf50',Uncommon:'#2196f3',Rare:'#9c27b0','Very Rare':'#ff6d00',Extreme:'#f9a825'};
const RAR_C:Record<string,string>={Common:'#4caf50',Uncommon:'#2196f3',Rare:'#9c27b0',Epic:'#ff6d00',Legendary:'#f9a825'};
const RAR_F=['All','Common','Uncommon','Rare','Epic','Legendary'];
const fmt=(n:number)=>n>=1_000_000?`${(n/1_000_000).toFixed(2)}M`:n>=1_000?`${(n/1_000).toFixed(1)}k`:Math.round(n).toString();

type MutT = typeof MUTATIONS[number];
type BTab = 'home'|'stocks'|'calc'|'journal';
type CTab = 'crops'|'mutations'|'settings';

const G='#2e7d32', GL='#e8f5e9', GM='#c8e6c9', W='#ffffff', TD='#1b2e1c', TM='#4a6e4b', TL='#8aab8b';
const WARN='#e53935';

// ─── DASHBOARD DATA ───────────────────────────────────────────────────────────
// Discord stock channel deep links (fallback)
const DISCORD_CROP_URL = 'https://discord.com/channels/1392614350686130198/1474799488689377463';
const DISCORD_GEAR_URL = 'https://discord.com/channels/1392614350686130198/1474799504401236090';
const STOCK_URL        = 'https://gardenhorizonswiki.com/stock/';

const REFERENCE_LIST = [
  { emoji:'🥕', name:'Carrot',       note:'Common · Base 28' },
  { emoji:'🌽', name:'Corn',         note:'Common · Base 15' },
  { emoji:'🧅', name:'Onion',        note:'Uncommon · Base 300' },
  { emoji:'🍄', name:'Mushroom',     note:'Uncommon · Base 40' },
  { emoji:'🍎', name:'Apple',        note:'Rare · Base 270' },
  { emoji:'🌾', name:'Wheat',        note:'Epic · Base 7200' },
  { emoji:'🥔', name:'Potato',       note:'Epic · Base 1500' },
  { emoji:'🍒', name:'Cherry',       note:'Legendary · Base 8000' },
  { emoji:'🥬', name:'Cabbage',      note:'Legendary · Base 60000' },
  { emoji:'🌸', name:'Dawn Blossom', note:'Legendary · Base 12000' },
];

// ─── COUNTDOWN HELPERS ────────────────────────────────────────────────────────
const pad = (n:number) => String(n).padStart(2,'0');

function getNextSunday730(): Date {
  const now = new Date();
  const target = new Date(now);
  const daysUntilSun = (7 - now.getDay()) % 7;
  target.setDate(now.getDate() + (daysUntilSun === 0 ? 0 : daysUntilSun));
  target.setHours(19, 30, 0, 0);
  if (target <= now) target.setDate(target.getDate() + 7);
  return target;
}

type Countdown = { days:number; hours:number; mins:number; secs:number; label:string; isNow:boolean };

function calcCountdown(): Countdown {
  const now = new Date();
  const target = getNextSunday730();
  const diff = target.getTime() - now.getTime();
  const isSunday = now.getDay() === 0;
  const h = now.getHours(), m = now.getMinutes();
  const isNow = isSunday && ((h === 19 && m >= 30) || (h === 20 && m < 30));
  if (isNow) return { days:0, hours:0, mins:0, secs:0, label:'🔴 LIVE NOW', isNow:true };
  const totalSecs = Math.max(0, Math.floor(diff / 1000));
  const days  = Math.floor(totalSecs / 86400);
  const hours = Math.floor((totalSecs % 86400) / 3600);
  const mins  = Math.floor((totalSecs % 3600) / 60);
  const secs  = totalSecs % 60;
  let label = '';
  if (days > 0)       label = `${days}d ${hours}h`;
  else if (hours > 0) label = `${hours}h ${mins}m`;
  else if (mins > 0)  label = `${mins}m ${secs}s`;
  else                label = `${secs}s`;
  return { days, hours, mins, secs, label, isNow:false };
}

// ─── RIPENING SLIDER ──────────────────────────────────────────────────────────
function RipeningSlider({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const MIN = 1.0, MAX = 3.9;
  const trackWidth = useRef(0);
  const trackRef = useRef<View>(null);

  const stageColor = value < 2.0 ? '#66bb6a' : value < 3.0 ? '#42a5f5' : G;
  const stageName  = value < 2.0 ? 'Unripe'  : value < 3.0 ? 'Ripened' : 'Lush';
  const stageEmoji = value < 2.0 ? '🌱'      : value < 3.0 ? '🌿'      : '🌳';
  const pct = (value - MIN) / (MAX - MIN);

  const resolveTouch = useCallback((e: GestureResponderEvent) => {
    trackRef.current?.measure((_x, _y, w, _h, px) => {
      const relX = e.nativeEvent.pageX - px;
      const clamped = Math.max(0, Math.min(w, relX));
      const raw = MIN + (clamped / w) * (MAX - MIN);
      onChange(Math.round(raw * 10) / 10);
    });
  }, [onChange]);

  const PRESETS = [{l:'🌱 Unripe',v:1.0},{l:'🌿 Ripened',v:2.0},{l:'🌳 Lush',v:3.0},{l:'✨ Full',v:3.9}];

  return (
    <View style={sl.card}>
      <View style={sl.topRow}>
        <View>
          <Text style={sl.stageName}>{stageEmoji} {stageName}</Text>
          <Text style={sl.stageRange}>{value < 2.0 ? '1.0× – 1.9×' : value < 3.0 ? '2.0× – 2.9×' : '3.0× – 3.9×'}</Text>
        </View>
        <View style={[sl.badge, {backgroundColor: stageColor}]}>
          <Text style={sl.badgeNum}>{value.toFixed(1)}</Text>
          <Text style={sl.badgeMult}>×</Text>
        </View>
      </View>

      <View style={sl.trackWrap}>
        <View
          ref={trackRef}
          style={sl.track}
          onLayout={e => { trackWidth.current = e.nativeEvent.layout.width; }}
          onStartShouldSetResponder={() => true}
          onMoveShouldSetResponder={() => true}
          onResponderGrant={resolveTouch}
          onResponderMove={resolveTouch}
        >
          <View style={[sl.fill, {width: `${pct*100}%` as any, backgroundColor: stageColor}]} />
          <View style={[sl.zoneBand, {left:0, width:'37.04%', backgroundColor:'#66bb6a18'}]}/>
          <View style={[sl.zoneBand, {left:'37.04%', width:'34.07%', backgroundColor:'#2196f318'}]}/>
          <View style={[sl.zoneBand, {left:'71.11%', width:'28.89%', backgroundColor:G+'18'}]}/>
          {[1.0, 2.0, 3.0, 3.9].map(v => (
            <View key={v} style={[sl.tick, {left: `${((v-MIN)/(MAX-MIN))*100}%` as any}]}>
              <Text style={sl.tickLabel}>{v.toFixed(1)}</Text>
            </View>
          ))}
          <View style={[sl.thumb, {left: `${pct*100}%` as any, marginLeft:-16, backgroundColor: stageColor}]}>
            <Text style={sl.thumbVal}>{value.toFixed(1)}</Text>
          </View>
        </View>
      </View>

      <View style={sl.presets}>
        {PRESETS.map(p => {
          const active = Math.abs(value - p.v) < 0.05;
          const col = p.v < 2.0 ? '#66bb6a' : p.v < 3.0 ? '#42a5f5' : G;
          return (
            <TouchableOpacity
              key={p.v}
              style={[sl.presetBtn, active && {backgroundColor: col, borderColor: col}]}
              onPress={() => onChange(p.v)}
            >
              <Text style={[sl.presetT, active && {color: W, fontWeight:'900'}]}>{p.l}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const sl = StyleSheet.create({
  card:       {backgroundColor:W, borderRadius:16, padding:16, borderWidth:1.5, borderColor:GM},
  topRow:     {flexDirection:'row', justifyContent:'space-between', alignItems:'center', marginBottom:20},
  stageName:  {fontSize:20, fontWeight:'900', color:G},
  stageRange: {fontSize:12, color:TL, marginTop:3},
  badge:      {borderRadius:14, paddingHorizontal:16, paddingVertical:10, alignItems:'center', flexDirection:'row', gap:2},
  badgeNum:   {fontSize:26, fontWeight:'900', color:W},
  badgeMult:  {fontSize:16, fontWeight:'700', color:'rgba(255,255,255,0.7)', alignSelf:'flex-end', marginBottom:3},
  trackWrap:  {paddingHorizontal:16, marginBottom:28},
  track:      {height:10, backgroundColor:'#e8f5e9', borderRadius:5, position:'relative', overflow:'visible'},
  fill:       {position:'absolute', left:0, top:0, height:10, borderRadius:5},
  zoneBand:   {position:'absolute', top:0, height:10},
  tick:       {position:'absolute', top:-22, alignItems:'center', transform:[{translateX:-10}]},
  tickLabel:  {fontSize:9, color:TL, fontWeight:'600'},
  thumb:      {position:'absolute', top:-11, width:32, height:32, borderRadius:16, alignItems:'center', justifyContent:'center', shadowColor:'#000', shadowOffset:{width:0,height:3}, shadowOpacity:0.25, shadowRadius:5, elevation:6},
  thumbVal:   {fontSize:9, color:W, fontWeight:'900'},
  presets:    {flexDirection:'row', gap:6, marginTop:4},
  presetBtn:  {flex:1, alignItems:'center', paddingVertical:8, borderRadius:10, borderWidth:1.5, borderColor:GM, backgroundColor:'#f5fdf5'},
  presetT:    {fontSize:10, color:TM, fontWeight:'600'},
});

// ─── MAIN APP ─────────────────────────────────────────────────────────────────
export default function App() {
  const [bTab, setBTab]         = useState<BTab>('home');
  const [jSection, setJSection]  = useState<'menu'|'crops'|'mutations'|'data'>('menu');
  const [cTab, setCTab]         = useState<CTab>('crops');
  const [filter, setFilter]     = useState('All');
  const [filterOpen, setFO]     = useState(false);
  const [search, setSearch]     = useState('');
  const [crop, setCrop]         = useState(CROPS[16]);
  const [lush, setLush]         = useState(3.0);
  const [colorV, setColorV]     = useState(COLOR_VARIANTS[0]);
  const [muts, setMuts]         = useState<MutT[]>([]);
  const [wStr, setWStr]         = useState('0.12');
  const [mW, setMW]             = useState<number[]|null>(null);
  const [acc, setAcc]           = useState('Training...');
  const [tData, setTData]       = useState<TrainingEntry[]>(DEFAULT_TRAINING);
  const [dataLoaded, setDataLoaded] = useState(false);
  const [aiOpen, setAiOpen]     = useState(false);
  const [editE, setEditE]       = useState<TrainingEntry|null>(null);
  const [addMode, setAddMode]   = useState(false);
  const [newE, setNewE]         = useState<TrainingEntry|null>(null);
  const [detailE, setDetailE]   = useState<TrainingEntry|null>(null);
  const [chatMsgs, setChatMsgs] = useState<ChatMsg[]>([{role:'model', text:'Hi! I\'m your Garden Horizons assistant 🌱 Ask me anything about crops, mutations, prices, or farming strategies!'}]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const chatScrollRef = useRef<ScrollView>(null);
  const slideAnim    = useRef(new Animated.Value(0)).current;
  const addSlideAnim = useRef(new Animated.Value(0)).current;

  // countdown state
  const [cd, setCd] = useState<Countdown>(calcCountdown());
  useEffect(() => {
    const t = setInterval(() => setCd(calcCountdown()), 1000);
    return () => clearInterval(t);
  }, []);

  // youtube
  const YT_KEY = 'AIzaSyDehZx6BQ9g4EUdNuHGzlFfKwYI99PGsXY';
  const [ytVideos, setYtVideos]           = useState<YtVideo[]>([]);
  const [ytLoading, setYtLoading]         = useState(true);
  const [ytError, setYtError]             = useState('');
  const [ytPlaying, setYtPlaying]         = useState('');
  const [ytSearchInput, setYtSearchInput] = useState('');
  const [ytSearch, setYtSearch]           = useState('Garden Horizons');
  const [ytFeatured, setYtFeatured]       = useState<YtVideo|null>(null);

  const parseYtItems = (items: any[]): YtVideo[] => items.map((it: any) => ({
    id: it.id.videoId,
    title: it.snippet.title,
    channel: it.snippet.channelTitle,
    thumb: it.snippet.thumbnails?.medium?.url || it.snippet.thumbnails?.default?.url || '',
    publishedAt: it.snippet.publishedAt,
  }));

  const fetchYtVideos = useCallback(async (query: string) => {
    setYtLoading(true); setYtError('');
    try {
      const q = encodeURIComponent(query);
      const res = await fetch(`https://www.googleapis.com/youtube/v3/search?part=snippet&q=${q}&type=video&maxResults=10&order=viewCount&key=${YT_KEY}`);
      const json = await res.json();
      if (json.error) { setYtError(json.error.message); return; }
      setYtVideos(parseYtItems(json.items || []));
    } catch { setYtError('Could not load videos'); }
    finally { setYtLoading(false); }
  }, []);

  // fetch most-viewed featured video (noobsapiens) on mount
  useEffect(() => {
    (async () => {
      try {
        const q = encodeURIComponent('noobsapiens Garden Horizons stock');
        const res = await fetch(`https://www.googleapis.com/youtube/v3/search?part=snippet&q=${q}&type=video&maxResults=1&order=viewCount&key=${YT_KEY}`);
        const json = await res.json();
        if (!json.error && json.items?.length) setYtFeatured(parseYtItems(json.items)[0]);
      } catch {}
    })();
  }, []);

  // re-fetch whenever search query changes
  useEffect(() => { fetchYtVideos(ytSearch); }, [ytSearch]);

  // load saved training data on mount — Supabase first, AsyncStorage fallback
  useEffect(() => {
    (async () => {
      try {
        const { data, error } = await supabase
          .from('GH Data')
          .select('*')
          .order('created_at', { ascending: true });
        if (!error && data && data.length > 0) {
          setTData(data.map(rowToEntry));
          setDataLoaded(true);
          return;
        }
      } catch {}
      // fallback: local AsyncStorage
      try {
        const saved = await AsyncStorage.getItem(STORAGE_KEY);
        if (saved) {
          const parsed: TrainingEntry[] = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) setTData(parsed);
        }
      } catch {}
      setDataLoaded(true);
    })();
  }, []);

  // auto-save whenever tData changes (skip initial load)
  useEffect(() => {
    if (!dataLoaded) return;
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(tData)).catch(() => {});
  }, [tData, dataLoaded]);

  // export tData to CSV and share
  const exportCSV = useCallback(async () => {
    const rows = tData.map(d => `
      <tr>
        <td>${d.name}</td>
        <td style="text-align:right">${d.basePrice.toLocaleString()}</td>
        <td style="text-align:right">${d.baseWeight}kg</td>
        <td style="text-align:right">${d.actualWeight}kg</td>
        <td style="text-align:center">${d.rarityTier}</td>
        <td style="text-align:right">${d.mutationSum}&times;</td>
        <td style="text-align:right">${d.variantMult}&times;</td>
        <td style="text-align:right;font-weight:700;color:#2e7d32">${d.actualPrice.toLocaleString()}</td>
      </tr>`).join('');

    const html = `
<!DOCTYPE html><html><head><meta charset="utf-8">
<style>
  body { font-family: Arial, sans-serif; margin: 24px; color: #1b2e1c; }
  h1   { color: #2e7d32; font-size: 20px; margin-bottom: 4px; }
  p    { font-size: 12px; color: #4a6e4b; margin-bottom: 16px; }
  table{ width:100%; border-collapse:collapse; font-size:12px; }
  th   { background:#2e7d32; color:#fff; padding:8px 10px; text-align:left; }
  th:not(:first-child){ text-align:right; }
  td   { padding:7px 10px; border-bottom:1px solid #c8e6c9; }
  tr:nth-child(even) td { background:#f3faf3; }
  .footer{ margin-top:20px; font-size:10px; color:#8aab8b; text-align:center; }
</style></head><body>
<h1>&#127807; Garden Horizons &mdash; ML Training Data</h1>
<p>Exported ${new Date().toLocaleDateString()} &bull; ${tData.length} data point${tData.length!==1?'s':''} &bull; Model accuracy: ${acc.includes('%')?acc.split('·')[0].trim():'calculating...'}</p>
<table>
  <thead><tr>
    <th>Crop</th><th>Base Price</th><th>Base Wt</th><th>Actual Wt</th>
    <th>Rarity</th><th>Mutation</th><th>Variant</th><th>Actual Price</th>
  </tr></thead>
  <tbody>${rows}</tbody>
</table>
<p class="footer">Garden Horizons Calculator &mdash; ML Training Data Export</p>
</body></html>`;

    if (Platform.OS === 'web') {
      const win = (window as any).open('', '_blank');
      win.document.write(html);
      win.document.close();
      win.print();
      return;
    }
    try {
      const { uri } = await Print.printToFileAsync({ html, base64: false });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: 'Export ML Data as PDF', UTI: 'com.adobe.pdf' });
      }
    } catch (e) { console.warn('PDF export failed', e); }
  }, [tData, acc]);

  // Train on data change — deferred so UI stays interactive
  useEffect(() => {
    const timer = setTimeout(() => {
      const w = trainModel(tData);
      setMW(w);
      if (tData.length) {
        const errs = tData.map(d => {
          const p = predict(w, d.basePrice, d.baseWeight, d.actualWeight, d.rarityTier, d.mutationSum, d.variantMult);
          return Math.abs(p - d.actualPrice) / d.actualPrice * 100;
        });
        setAcc(`~${(100 - errs.reduce((a,b)=>a+b,0)/errs.length).toFixed(1)}% avg · ${tData.length} data points`);
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [tData]);

  const openAI = () => {
    setAiOpen(true);
    Animated.spring(slideAnim, {toValue:1, useNativeDriver:true, tension:60, friction:11}).start();
  };
  const closeAI = () => {
    Animated.timing(slideAnim, {toValue:0, duration:220, useNativeDriver:true}).start(() => {
      setAiOpen(false); setEditE(null);
    });
  };
  const openAdd = () => {
    setNewE(buildEntry());
    setAddMode(true);
    Animated.spring(addSlideAnim, {toValue:1, useNativeDriver:true, tension:60, friction:11}).start();
  };
  const closeAdd = () => {
    Animated.timing(addSlideAnim, {toValue:0, duration:220, useNativeDriver:true}).start(() => {
      setAddMode(false); setNewE(null);
    });
  };

  const buildEntry = (): TrainingEntry => {
    const w    = parseFloat(wStr) || 0;
    const ms   = muts.reduce((a,m) => a + m.value, 0);
    const vm   = colorV.mult && colorV.value ? lush * colorV.value : lush;
    const est  = mW ? predict(mW, crop.basePrice, crop.baseWeight, w, crop.rarityTier, ms, vm) : 0;
    return {
      id:            Date.now().toString(),
      name:          `${crop.emoji} ${crop.name}`,
      basePrice:     crop.basePrice,
      baseWeight:    crop.baseWeight,
      actualWeight:  w,
      rarityTier:    crop.rarityTier,
      mutationSum:   Math.round(ms * 100) / 100,
      variantMult:   Math.round(vm * 100) / 100,
      actualPrice:   Math.round(est),
      mutationNames: muts.map(m => m.name),
    };
  };

  const weight   = parseFloat(wStr) || 0;
  const mutCount = muts.length;

  const toggleMut = (mut: MutT) => {
    if (muts.find(m => m.id === mut.id)) { setMuts(p => p.filter(m => m.id !== mut.id)); return; }
    setMuts(p => [...p, mut]);
  };

  const getMutState = (mut: MutT, cur: MutT[]) => {
    if (cur.find(m => m.id === mut.id)) return 'active';
    if (mut.isCombo) return mut.requires.every(r => cur.find(m => m.id === r)) ? 'combo-ready' : 'available';
    return 'available';
  };

  const filteredCrops = useMemo(() => {
    let list = filter === 'All' ? CROPS : CROPS.filter(c => c.rarity === filter);
    if (search.trim()) list = list.filter(c => c.name.toLowerCase().includes(search.toLowerCase()));
    return list;
  }, [filter, search]);

  const result = useMemo(() => {
    if (colorV.id === 'rainbow' || weight <= 0 || crop.tba || crop.basePrice === 0 || !mW) return null;
    const ms  = muts.reduce((a,m) => a + m.value, 0);
    const vm  = colorV.mult && colorV.value ? lush * colorV.value : lush;
    const est = predict(mW, crop.basePrice, crop.baseWeight, weight, crop.rarityTier, ms, vm);
    return { est: Math.round(est), low: Math.round(est*0.92), high: Math.round(est*1.08), mutTotal: 1+ms, vm: Math.round(vm*100)/100 };
  }, [crop, weight, lush, colorV, muts, mW]);

  // ── render ──────────────────────────────────────────────────────────────────
  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <StatusBar barStyle="dark-content" backgroundColor="#f0faf0"/>

      {/* HEADER — shown on calc tab */}
      {bTab === 'calc' && (
        <View style={s.header}>
          <View style={s.hL}>
            <Text style={{fontSize:28}}>🌱</Text>
            <View>
              <Text style={s.hTitle}>Garden Horizons</Text>
              <Text style={s.hSub}>ML-Powered Calculator</Text>
            </View>
          </View>
          <TouchableOpacity style={s.aiBtn} onPress={openAI}>
            <Text style={s.aiBtnT}>🧠 AI</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* PRICE CARD */}
      {bTab === 'calc' && (
        <View style={s.priceCard}>
          {!mW ? (
            <View style={s.ph}><Text style={s.phT}>🧠 Training model...</Text></View>
          ) : crop.tba || crop.basePrice === 0 ? (
            <View style={s.ph}><Text style={s.phT}>⏳ {crop.name} — Price TBA</Text></View>
          ) : colorV.id === 'rainbow' ? (
            <View style={s.ph}><Text style={s.phT}>🌈 Rainbow variant TBA</Text></View>
          ) : result ? (
            <View style={s.priceInner}>
              <View style={{flex:1}}>
                <Text style={s.pLab}>ML PREDICTED PRICE</Text>
                <Text style={s.pMain}>💰 {result.est.toLocaleString()}</Text>
                <Text style={s.pRange}>{result.low.toLocaleString()} – {result.high.toLocaleString()} shillings</Text>
                <Text style={s.pAcc}>{acc}</Text>
              </View>
              <View style={{gap:5}}>
                <MPill l={crop.name} v={crop.emoji}/>
                <MPill l="Variant" v={`×${result.vm}`}/>
                <MPill l="Mutations" v={`×${result.mutTotal.toFixed(1)}`}/>
              </View>
            </View>
          ) : (
            <View style={s.ph}><Text style={s.phT}>Select a crop to calculate</Text></View>
          )}
        </View>
      )}

      {/* INNER TABS — only in calc mode */}
      {bTab === 'calc' && (
        <>
          <View style={s.innerBar}>
            <View style={s.innerTabs}>
              {(['crops','mutations','settings'] as CTab[]).map(t => {
                const active = cTab === t;
                const icon = t==='crops'?'🌿':t==='mutations'?'⚡':'⚙️';
                const badge = t==='mutations' && mutCount>0 ? mutCount : null;
                return (
                  <TouchableOpacity key={t} style={[s.iTab, active&&s.iTabA]} onPress={() => setCTab(t)}>
                    <Text style={s.iTabIco}>{icon}</Text>
                    <Text style={[s.iTabT, active&&s.iTabTA]}>{t.charAt(0).toUpperCase()+t.slice(1)}</Text>
                    {badge && <View style={s.iBadge}><Text style={s.iBadgeT}>{badge}</Text></View>}
                  </TouchableOpacity>
                );
              })}
            </View>
            {cTab === 'crops' && (
              <View style={s.filterRow}>
                <View style={s.searchBox}>
                  <Text style={{fontSize:13,marginRight:4}}>🔍</Text>
                  <TextInput style={s.searchIn} value={search} onChangeText={setSearch} placeholder="Search crops..." placeholderTextColor={TL}/>
                  {search.length>0 && <TouchableOpacity onPress={()=>setSearch('')}><Text style={{fontSize:12,color:TL,paddingLeft:6}}>✕</Text></TouchableOpacity>}
                </View>
                <TouchableOpacity style={s.fBtn} onPress={()=>setFO(!filterOpen)}>
                  <Text style={s.fBtnT}>{filter}</Text>
                  <Text style={{fontSize:10,color:W}}>{filterOpen?'▲':'▼'}</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          {/* Dropdown */}
          {filterOpen && cTab==='crops' && (
            <View style={s.fMenu}>
              {RAR_F.map(r => {
                const col = r==='All' ? G : RAR_C[r];
                const active = filter===r;
                return (
                  <TouchableOpacity key={r} style={[s.fMI, active&&{backgroundColor:col+'18'}]}
                    onPress={()=>{setFilter(r);setFO(false);}}>
                    {r!=='All' && <View style={[s.fDot,{backgroundColor:col}]}/>}
                    <Text style={[s.fMIT, active&&{color:col,fontWeight:'800'}]}>{r}</Text>
                    {active && <Text style={{fontSize:13,fontWeight:'800',color:col}}>✓</Text>}
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </>
      )}

      {/* MAIN SCROLL */}
      {bTab !== 'stocks' && <ScrollView style={s.scroll} contentContainerStyle={s.scrollC} showsVerticalScrollIndicator={false}>

        {/* ── HOME / DASHBOARD ── */}
        {bTab==='home' && (
          <View style={{paddingTop:6}}>

            {/* Dashboard header card */}
            <View style={s.dashHdr}>
              <View style={s.dashHdrLeft}>
                <Text style={s.dashTitle}>Garden Horizon</Text>
                <Text style={s.dashSub}>Live Dashboard</Text>
              </View>
              <View style={s.dashBadge}>
                <Text style={s.dashBadgeEmoji}>🌿</Text>
              </View>
            </View>

            {/* COUNTDOWN */}
            <View style={s.secBlock}>
              <View style={s.secTitleRow}>
                <View style={s.secAccent}/>
                <Text style={s.secTitleT}>{cd.isNow ? 'ADMIN ABUSE — LIVE' : 'NEXT ADMIN ABUSE'}</Text>
              </View>
            </View>
            <View style={[s.clockCard, cd.isNow && {backgroundColor:WARN}]}>
              <Text style={s.clockEvery}>
                {cd.isNow ? '⚠️ Event is happening RIGHT NOW!' : 'Every Sunday at 7:30 PM'}
              </Text>
              {cd.isNow ? (
                <View style={s.liveRow}>
                  <View style={s.livePulse}/>
                  <Text style={s.liveText}>LIVE NOW</Text>
                </View>
              ) : (
                <View style={s.clockRow}>
                  <ClockUnit value={pad(cd.days)}  label="DAYS"/>
                  <Text style={s.clockColon}>:</Text>
                  <ClockUnit value={pad(cd.hours)} label="HRS"/>
                  <Text style={s.clockColon}>:</Text>
                  <ClockUnit value={pad(cd.mins)}  label="MIN"/>
                  <Text style={s.clockColon}>:</Text>
                  <ClockUnit value={pad(cd.secs)}  label="SEC"/>
                </View>
              )}
              {!cd.isNow && (
                <View style={s.cdFooter}>
                  <Text style={s.cdFooterT}>⚡ {cd.label} remaining</Text>
                </View>
              )}
            </View>

            {/* STOCKS */}
            <View style={s.secBlock}>
              <View style={s.secTitleRow}>
                <View style={s.secAccent}/>
                <Text style={s.secTitleT}>LIVE GARDEN STOCKS</Text>
              </View>
              <Text style={s.secCaption}>Seeds, gears & weather · auto-refreshes every 5 min</Text>
            </View>
            <TouchableOpacity style={s.stockTeaser} onPress={() => setBTab('stocks')} activeOpacity={0.82}>
              <View style={s.stockTeaserL}>
                <View style={s.stockTeaserChip}>
                  <View style={s.stockTeaserDot}/>
                  <Text style={s.stockTeaserChipT}>LIVE</Text>
                </View>
                <Text style={s.stockTeaserTitle}>View Live Stocks</Text>
                <Text style={s.stockTeaserSub}>gardenhorizonswiki.com</Text>
              </View>
              <Text style={s.stockTeaserArrow}>📈</Text>
            </TouchableOpacity>

            {/* YOUTUBE VIDEOS */}
            <View style={s.secBlock}>
              <View style={s.secTitleRow}>
                <View style={s.secAccent}/>
                <Text style={s.secTitleT}>LATEST VIDEOS</Text>
              </View>
            </View>

            {/* ── Search bar ── */}
            <View style={s.ytSearchRow}>
              <TextInput
                style={s.ytSearchInput}
                placeholder="Search videos…"
                placeholderTextColor={TL}
                value={ytSearchInput}
                onChangeText={setYtSearchInput}
                onSubmitEditing={() => { if (ytSearchInput.trim()) { setYtSearch(ytSearchInput.trim()); setYtSearchInput(''); setYtPlaying(''); } }}
                returnKeyType="search"
              />
              <TouchableOpacity
                style={s.ytSearchBtn}
                onPress={() => { if (ytSearchInput.trim()) { setYtSearch(ytSearchInput.trim()); setYtSearchInput(''); setYtPlaying(''); } }}
              >
                <Text style={s.ytSearchBtnT}>🔍</Text>
              </TouchableOpacity>
            </View>

            {/* ── Inline player ── */}
            {ytPlaying !== '' && (
              <View style={s.ytInlineBox}>
                <WebView
                  source={{ uri: `https://m.youtube.com/watch?v=${ytPlaying}` }}
                  style={s.ytInlineWv}
                  originWhitelist={['*']}
                  allowsFullscreenVideo={true}
                  allowsInlineMediaPlayback={true}
                  javaScriptEnabled={true}
                  domStorageEnabled={true}
                  mediaPlaybackRequiresUserAction={false}
                  startInLoadingState={true}
                  renderLoading={() => (
                    <View style={s.ytInlineLoader}>
                      <ActivityIndicator color={G} size="small" />
                    </View>
                  )}
                />
                <TouchableOpacity style={s.ytInlineClose} onPress={() => setYtPlaying('')} activeOpacity={0.85}>
                  <Text style={s.ytInlineCloseT}>✕  Close</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* ── Featured / most-viewed ── */}
            {ytFeatured && (
              <TouchableOpacity
                style={[s.ytFeatCard, ytPlaying === ytFeatured.id && s.ytFeatCardActive]}
                activeOpacity={0.85}
                onPress={() => setYtPlaying(ytPlaying === ytFeatured!.id ? '' : ytFeatured!.id)}
              >
                <View style={s.ytFeatBadge}><Text style={s.ytFeatBadgeT}>🔥 MOST VIEWED</Text></View>
                <Image source={{ uri: ytFeatured.thumb }} style={s.ytFeatThumb} resizeMode="cover"/>
                {ytPlaying !== ytFeatured.id && (
                  <View style={s.ytFeatPlayBtn}>
                    <Text style={{ fontSize: 26, color: W }}>▶</Text>
                  </View>
                )}
                <View style={s.ytFeatInfo}>
                  <Text style={s.ytFeatTitle} numberOfLines={2}>{ytFeatured.title}</Text>
                  <Text style={s.ytFeatChannel}>▶ {ytFeatured.channel}</Text>
                </View>
              </TouchableOpacity>
            )}

            {/* ── Video list ── */}
            {ytLoading && (
              <View style={s.ytLoadBox}>
                <ActivityIndicator color={G} size="small"/>
                <Text style={s.ytLoadT}>Loading videos…</Text>
              </View>
            )}
            {!ytLoading && ytError !== '' && (
              <View style={s.ytErrBox}>
                <Text style={s.ytErrT}>⚠️ {ytError}</Text>
              </View>
            )}
            {!ytLoading && ytError === '' && ytVideos.map(v => (
              <TouchableOpacity
                key={v.id}
                style={[s.ytCard, ytPlaying === v.id && s.ytCardActive]}
                activeOpacity={0.82}
                onPress={() => setYtPlaying(ytPlaying === v.id ? '' : v.id)}
              >
                <Image source={{ uri: v.thumb }} style={s.ytThumb} resizeMode="cover"/>
                <View style={s.ytPlayOverlay}>
                  <Text style={{ fontSize: 16, color: W }}>{ytPlaying === v.id ? '■' : '▶'}</Text>
                </View>
                <View style={s.ytInfo}>
                  <Text style={s.ytTitle} numberOfLines={2}>{v.title}</Text>
                  <View style={s.ytMeta}>
                    <Text style={s.ytChannel}>▶ {v.channel}</Text>
                    <Text style={s.ytDate}>{new Date(v.publishedAt).toLocaleDateString()}</Text>
                  </View>
                </View>
                <Text style={[s.ytArrow, ytPlaying===v.id&&{color:G}]}>{ytPlaying===v.id?'■':'›'}</Text>
              </TouchableOpacity>
            ))}

            <View style={{height:8}}/>
          </View>
        )}

        {/* ── JOURNAL ── */}
        {bTab==='journal' && (
          <View style={{paddingTop:4}}>

            {/* ── JOURNAL MENU ── */}
            {jSection==='menu' && (
              <>
                <View style={s.journalHdr}>
                  <Text style={s.journalTitle}>📔 Journal</Text>
                  <Text style={s.journalSub}>Crops · Mutations · Your training data</Text>
                </View>

                {/* 2-column grid */}
                <View style={s.jMenuGrid}>
                  {/* Crops */}
                  <TouchableOpacity style={s.jMenuCard} onPress={()=>setJSection('crops')} activeOpacity={0.8}>
                    <View style={[s.jMenuIcon, {backgroundColor:'#e8f5e9'}]}>
                      <Text style={{fontSize:30}}>🥕</Text>
                    </View>
                    <Text style={s.jMenuCardTitle}>Crops</Text>
                    <Text style={s.jMenuCardSub}>{CROPS.length} crops
· base prices</Text>
                    <View style={[s.jMenuBadge, {backgroundColor:'#e8f5e9'}]}>
                      <Text style={[s.jMenuBadgeT, {color:G}]}>{CROPS.length} total</Text>
                    </View>
                  </TouchableOpacity>

                  {/* Mutations */}
                  <TouchableOpacity style={s.jMenuCard} onPress={()=>setJSection('mutations')} activeOpacity={0.8}>
                    <View style={[s.jMenuIcon, {backgroundColor:'#fff3e0'}]}>
                      <Text style={{fontSize:30}}>⚡</Text>
                    </View>
                    <Text style={s.jMenuCardTitle}>Mutations</Text>
                    <Text style={s.jMenuCardSub}>{MUTATIONS.length} types
· multipliers</Text>
                    <View style={[s.jMenuBadge, {backgroundColor:'#fff3e0'}]}>
                      <Text style={[s.jMenuBadgeT, {color:'#e65100'}]}>{MUTATIONS.length} total</Text>
                    </View>
                  </TouchableOpacity>

                  {/* Data — full-width card */}
                  <TouchableOpacity style={[s.jMenuCard, s.jMenuCardFull]} onPress={()=>setJSection('data')} activeOpacity={0.8}>
                    <View style={[s.jMenuIcon, {backgroundColor:'#e3f2fd'}]}>
                      <Text style={{fontSize:30}}>📊</Text>
                    </View>
                    <View style={{flex:1}}>
                      <Text style={s.jMenuCardTitle}>ML Training Data</Text>
                      <Text style={s.jMenuCardSub}>{tData.length} data point{tData.length!==1?'s':''} saved · export to CSV</Text>
                    </View>
                    <View style={[s.jMenuBadge, {backgroundColor:'#e3f2fd', marginTop:0}]}>
                      <Text style={[s.jMenuBadgeT, {color:'#1565c0'}]}>{tData.length} pts</Text>
                    </View>
                  </TouchableOpacity>
                </View>
              </>
            )}

            {/* ── CROPS SECTION ── */}
            {jSection==='crops' && (
              <>
                <TouchableOpacity style={s.jBackBtn} onPress={()=>setJSection('menu')} activeOpacity={0.75}>
                  <Text style={s.jBackBtnT}>← Journal</Text>
                </TouchableOpacity>
                <View style={s.journalHdr}>
                  <Text style={s.journalTitle}>🥕 Crops</Text>
                  <Text style={s.journalSub}>{CROPS.length} crops · base price &amp; rarity reference</Text>
                </View>
                {(['Common','Uncommon','Rare','Epic','Legendary'] as const).map(rar => {
                  const group = CROPS.filter(c=>c.rarity===rar);
                  const col = RAR_C[rar];
                  return (
                    <View key={rar} style={{marginBottom:14}}>
                      <View style={[s.jSectionTag, {backgroundColor:col+'22', borderColor:col+'55'}]}>
                        <View style={[s.jSectionDot, {backgroundColor:col}]}/>
                        <Text style={[s.jSectionTagT, {color:col}]}>{rar}</Text>
                      </View>
                      <View style={s.cropGrid}>
                        {group.map(c => (
                          <View key={c.name} style={[s.cropCard, {borderColor:col, borderWidth:1.5}]}>
                            {c.tba && <View style={s.tbaBadge}><Text style={{fontSize:7,color:'#f57f17',fontWeight:'800'}}>TBA</Text></View>}
                            <Text style={{fontSize:24}}>{c.emoji}</Text>
                            <Text style={[s.cName, {color:TD}]}>{c.name}</Text>
                            <Text style={[s.cRar, {color:col}]}>{c.rarity}</Text>
                            <Text style={{fontSize:9,color:TL,marginTop:2}}>
                              {c.basePrice>0 ? fmt(c.basePrice)+' base' : '—'}
                            </Text>
                          </View>
                        ))}
                      </View>
                    </View>
                  );
                })}
              </>
            )}

            {/* ── MUTATIONS SECTION ── */}
            {jSection==='mutations' && (
              <>
                <TouchableOpacity style={s.jBackBtn} onPress={()=>setJSection('menu')} activeOpacity={0.75}>
                  <Text style={s.jBackBtnT}>← Journal</Text>
                </TouchableOpacity>
                <View style={s.journalHdr}>
                  <Text style={s.journalTitle}>⚡ Mutations</Text>
                  <Text style={s.journalSub}>{MUTATIONS.length} mutations · stacking multipliers</Text>
                </View>
                {MUTATIONS.map(m => {
                  const col = MUT_C[m.rarity];
                  return (
                    <View key={m.id} style={[s.jMutCard, {borderLeftColor:col}]}>
                      <View style={{flexDirection:'row', alignItems:'center', gap:10, marginBottom:4}}>
                        <Text style={{fontSize:24}}>{m.weather}</Text>
                        <View style={{flex:1}}>
                          <View style={{flexDirection:'row', alignItems:'center', gap:6}}>
                            <Text style={s.jMutName}>{m.name}</Text>
                            <View style={[s.jMutRarBadge, {backgroundColor:col+'22'}]}>
                              <Text style={[s.jMutRarT, {color:col}]}>{m.rarity}</Text>
                            </View>
                          </View>
                          <Text style={s.jMutTrigger}>{m.trigger}</Text>
                        </View>
                        <View style={[s.jMutMult, {backgroundColor:col+'18', borderColor:col+'55'}]}>
                          <Text style={[s.jMutMultT, {color:col}]}>×{m.value}</Text>
                        </View>
                      </View>
                      <Text style={s.jMutDesc}>{m.desc}</Text>
                      {m.isCombo && (
                        <Text style={s.jMutCombo}>🔗 Combo: requires {m.requires.join(' + ')}</Text>
                      )}
                    </View>
                  );
                })}
              </>
            )}

            {/* ── DATA SECTION ── */}
            {jSection==='data' && (
              <>
                <TouchableOpacity style={s.jBackBtn} onPress={()=>setJSection('menu')} activeOpacity={0.75}>
                  <Text style={s.jBackBtnT}>← Journal</Text>
                </TouchableOpacity>
                <View style={s.journalHdr}>
                  <Text style={s.journalTitle}>📊 ML Training Data</Text>
                  <Text style={s.journalSub}>Your ML training data · export to Excel</Text>
                </View>

                <View style={s.jStatsRow}>
                  <View style={s.jStatCard}>
                    <Text style={s.jStatNum}>{tData.length}</Text>
                    <Text style={s.jStatLbl}>Data Points</Text>
                  </View>
                  <View style={s.jStatCard}>
                    <Text style={s.jStatNum}>{acc.includes('%') ? acc.split('%')[0].replace('~','') + '%' : '–'}</Text>
                    <Text style={s.jStatLbl}>Model Acc</Text>
                  </View>
                  <View style={s.jStatCard}>
                    <Text style={s.jStatNum}>{[...new Set(tData.map(d=>d.name))].length}</Text>
                    <Text style={s.jStatLbl}>Crops</Text>
                  </View>
                </View>

                <TouchableOpacity style={s.exportBtn} onPress={exportCSV} activeOpacity={0.82}>
                  <Text style={s.exportBtnIcon}>📄</Text>
                  <View style={{flex:1}}>
                    <Text style={s.exportBtnTitle}>Download as PDF</Text>
                    <Text style={s.exportBtnSub}>All {tData.length} data point{tData.length!==1?'s':''} · opens share sheet</Text>
                  </View>
                  <Text style={{fontSize:18}}>↗️</Text>
                </TouchableOpacity>

                <View style={s.jTableHeader}>
                  <Text style={[s.jTableHCell, {flex:2}]}>Crop</Text>
                  <Text style={s.jTableHCell}>Actual 💰</Text>
                  <Text style={s.jTableHCell}>Wt</Text>
                  <Text style={s.jTableHCell}>Mut</Text>
                </View>
                {tData.map((d,i) => (
                  <TouchableOpacity key={d.id} style={[s.jTableRow, i%2===1&&{backgroundColor:'#f3faf3'}]} onPress={()=>setDetailE(d)} activeOpacity={0.75}>
                    <Text style={[s.jTableCell, {flex:2, fontWeight:'700', color:TD}]} numberOfLines={1}>{d.name}</Text>
                    <Text style={s.jTableCell}>{fmt(d.actualPrice)}</Text>
                    <Text style={s.jTableCell}>{d.actualWeight}kg</Text>
                    <Text style={s.jTableCell}>{d.mutationSum}×</Text>
                  </TouchableOpacity>
                ))}
                {tData.length === 0 && (
                  <View style={s.jEmpty}>
                    <Text style={{fontSize:36, marginBottom:10}}>🌱</Text>
                    <Text style={s.jEmptyT}>No data points yet</Text>
                    <Text style={s.jEmptyS}>Add entries via the 🧠 AI button in Calculator tab</Text>
                  </View>
                )}
              </>
            )}

            <View style={{height:20}}/>
          </View>
        )}

        {/* ── CALC — CROPS ── */}
        {bTab==='calc' && cTab==='crops' && (
          <View style={s.cropGrid}>
            {filteredCrops.map(c => {
              const rc = RAR_C[c.rarity];
              const active = crop.name===c.name;
              return (
                <TouchableOpacity key={c.name}
                  style={[s.cropCard, active&&{borderColor:rc,backgroundColor:rc+'12'}, c.tba&&{opacity:0.4}]}
                  onPress={()=>{if(!c.tba){setCrop(c);setWStr(String(c.baseWeight));}}}
                  activeOpacity={c.tba?1:0.7}>
                  {c.tba && <View style={s.tbaBadge}><Text style={{fontSize:7,color:'#f57f17',fontWeight:'800'}}>TBA</Text></View>}
                  {active && <View style={[s.aDot,{backgroundColor:rc}]}/>}
                  <Text style={{fontSize:24}}>{c.emoji}</Text>
                  <Text style={[s.cName, active&&{color:rc,fontWeight:'800'}]}>{c.name}</Text>
                  <Text style={[s.cRar, {color:rc}]}>{c.rarity}</Text>
                  {!c.tba && c.basePrice>0 ? (
                    <View style={{flexDirection:'row',alignItems:'center',gap:2,marginTop:3}}>
                      <Text style={{fontSize:9,color:TL}}>{fmt(c.basePrice)}</Text>
                      <Text style={{fontSize:8,color:TL}}>→</Text>
                      <Text style={{fontSize:9,color:G,fontWeight:'700'}}>{fmt(c.basePrice*3)}🌳</Text>
                    </View>
                  ) : <Text style={{fontSize:9,color:TL}}>—</Text>}
                </TouchableOpacity>
              );
            })}
            {filteredCrops.length===0 && (
              <View style={{flex:1,alignItems:'center',paddingTop:40}}>
                <Text style={{fontSize:14,color:TL}}>No results for "{search}"</Text>
              </View>
            )}
          </View>
        )}

        {/* ── CALC — MUTATIONS ── */}
        {bTab==='calc' && cTab==='mutations' && (
          <View>
            <View style={s.infoBanner}>
              <Text style={{fontSize:13,color:TM,lineHeight:18}}>Mutations <Text style={{fontWeight:'800',color:G}}>freely stack</Text>. Tap any combination — combos 🔗 show when ingredients are active.</Text>
            </View>
            {mutCount>0 && (
              <View style={s.mutSum}>
                <View style={{flex:1}}>
                  <Text style={{fontSize:10,color:TL,letterSpacing:1,fontWeight:'700'}}>MUTATION TOTAL</Text>
                  <Text style={{fontSize:13,color:TM,marginTop:2}}>
                    1 + {muts.map(m=>m.value).join(' + ')} = <Text style={{color:G,fontWeight:'900'}}>×{(1+muts.reduce((a,m)=>a+m.value,0)).toFixed(1)}</Text>
                  </Text>
                </View>
                <TouchableOpacity style={s.clearBtn} onPress={()=>setMuts([])}>
                  <Text style={{fontSize:13,color:G,fontWeight:'800'}}>Clear all</Text>
                </TouchableOpacity>
              </View>
            )}
            {MUTATIONS.map(mut => {
              const st = getMutState(mut, muts);
              const rc = MUT_C[mut.rarity];
              const isA=st==='active', isR=st==='combo-ready';
              return (
                <TouchableOpacity key={mut.id}
                  style={[s.mutRow, isA&&{backgroundColor:rc+'18',borderColor:rc}, isR&&{backgroundColor:'#fff9c4',borderColor:'#f9a825'}]}
                  onPress={()=>toggleMut(mut)} activeOpacity={0.7}>
                  <View style={[s.mutChk, isA&&{backgroundColor:rc,borderColor:rc}, isR&&{backgroundColor:'#f9a825',borderColor:'#f9a825'}]}>
                    {isA && <Text style={{fontSize:13,color:W,fontWeight:'900'}}>✓</Text>}
                    {!isA && isR && <Text style={{fontSize:13,color:W,fontWeight:'900'}}>!</Text>}
                  </View>
                  <Text style={{fontSize:20,flexShrink:0}}>{mut.weather}</Text>
                  <View style={{flex:1}}>
                    <View style={{flexDirection:'row',alignItems:'center',gap:6}}>
                      <Text style={[s.mutName, isA&&{color:rc}]}>{mut.name}</Text>
                      {mut.isCombo && <View style={s.coBadge}><Text style={{fontSize:9,fontWeight:'900',color:'#e65100'}}>🔗 COMBO</Text></View>}
                    </View>
                    <Text style={{fontSize:11,fontWeight:'600',marginTop:1,color:rc}}>{mut.rarity} · {mut.trigger}</Text>
                    <Text style={{fontSize:11,color:TL,marginTop:2}} numberOfLines={1}>{mut.desc}</Text>
                    {mut.isCombo && <Text style={{fontSize:11,color:'#f9a825',fontWeight:'700',marginTop:2}}>Requires: {mut.requires.join(' + ')}</Text>}
                  </View>
                  <View style={[s.mutBadge,{backgroundColor:rc+'20',borderColor:rc}]}>
                    <Text style={[s.mutBadgeT,{color:rc}]}>+{mut.value}×</Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {/* ── CALC — SETTINGS ── */}
        {bTab==='calc' && cTab==='settings' && (
          <View>
            <Text style={s.secT}>⚖️ Actual Weight</Text>
            <View style={s.weightCard}>
              <TextInput style={s.weightIn} value={wStr} onChangeText={setWStr} keyboardType="decimal-pad" placeholderTextColor="#aaa" placeholder="0.00"/>
              <Text style={{fontSize:18,color:TM,fontWeight:'700'}}>kg</Text>
              <View style={{alignItems:'flex-end'}}>
                <Text style={{fontSize:12,color:TL}}>Base: {crop.baseWeight}kg</Text>
                <Text style={{fontSize:15,fontWeight:'800',color:G,marginTop:3}}>
                  ×{weight>0?(weight/crop.baseWeight).toFixed(2):'—'} ratio
                </Text>
              </View>
            </View>

            <Text style={[s.secT,{marginTop:20}]}>🌱 Ripening Stage</Text>
            <RipeningSlider value={lush} onChange={setLush}/>

            <Text style={[s.secT,{marginTop:20}]}>🎨 Color Variant</Text>
            <View style={{flexDirection:'row',gap:8}}>
              {COLOR_VARIANTS.map(cv => (
                <TouchableOpacity key={cv.id} style={[s.optCard, colorV.id===cv.id&&s.optCardA]} onPress={()=>setColorV(cv)}>
                  <Text style={{fontSize:24}}>{cv.emoji}</Text>
                  <Text style={[s.optName, colorV.id===cv.id&&{color:G,fontWeight:'800'}]}>{cv.name}</Text>
                  <Text style={[s.optVal, colorV.id===cv.id&&{color:G}]}>
                    {cv.id==='none'?'—':cv.value==null?'TBA':`×${cv.value}`}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Add Data button at bottom of settings */}
            <TouchableOpacity
              style={{marginTop:28,backgroundColor:G,borderRadius:14,paddingVertical:15,alignItems:'center',flexDirection:'row',justifyContent:'center',gap:8}}
              onPress={openAdd}
              activeOpacity={0.82}
            >
              <Text style={{fontSize:18}}>➕</Text>
              <Text style={{fontSize:15,fontWeight:'900',color:W}}>Add Data Point</Text>
            </TouchableOpacity>
            <Text style={{fontSize:11,color:TL,textAlign:'center',marginTop:8}}>Saves current crop, weight, mutations &amp; variant to your training data</Text>
          </View>
        )}

        <View style={{height:30}}/>
      </ScrollView>}

      {/* STOCKS WEBVIEW SCREEN */}
      {bTab === 'stocks' && (
        <View style={s.wvScreen}>
          <View style={s.wvHdr}>
            <TouchableOpacity style={s.wvBackBtn} onPress={() => setBTab('home')}>
              <Text style={s.wvBackBtnT}>← Back</Text>
            </TouchableOpacity>
            <View style={s.wvHdrL}>
              <View style={s.wvLiveChip}>
                <View style={s.wvLiveDot}/>
                <Text style={s.wvLiveT}>LIVE</Text>
              </View>
              <View>
                <Text style={s.wvTitle}>Market Stocks</Text>
                <Text style={s.wvSub}>Updates every 5 min</Text>
              </View>
            </View>
            <TouchableOpacity style={s.wvExtBtn} onPress={() => Linking.openURL(STOCK_URL)}>
              <Text style={s.wvExtBtnT}>↗ Browser</Text>
            </TouchableOpacity>
          </View>
          {Platform.OS === 'web' ? (
            <View style={s.wvWebFallback}>
              <Text style={{fontSize:48, marginBottom:16}}>📈</Text>
              <Text style={s.wvWebFallbackTitle}>Live Market Stocks</Text>
              <Text style={s.wvWebFallbackSub}>
                {'WebView is only available on iOS & Android.\nOpen the stocks page in your browser:'}
              </Text>
              <TouchableOpacity style={s.wvRetryBtn} onPress={() => Linking.openURL(STOCK_URL)}>
                <Text style={s.wvRetryT}>↗ Open gardenhorizonswiki.com</Text>
              </TouchableOpacity>
              <View style={s.wvDiscordRow}>
                <TouchableOpacity style={s.wvDiscordBtn} onPress={() => Linking.openURL(DISCORD_CROP_URL)}>
                  <Text style={s.wvDiscordBtnT}>🌱 Crop Stocks on Discord</Text>
                </TouchableOpacity>
                <TouchableOpacity style={s.wvDiscordBtn} onPress={() => Linking.openURL(DISCORD_GEAR_URL)}>
                  <Text style={s.wvDiscordBtnT}>⚙️ Gear Stocks on Discord</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <WebView
              source={{ uri: STOCK_URL }}
              style={{ flex: 1 }}
              startInLoadingState
              renderLoading={() => (
                <View style={s.wvLoading}>
                  <ActivityIndicator size="large" color={G}/>
                  <Text style={s.wvLoadingT}>Loading live stock data…</Text>
                </View>
              )}
              renderError={() => (
                <View style={s.wvError}>
                  <Text style={{fontSize:36, marginBottom:12}}>⚠️</Text>
                  <Text style={s.wvErrorT}>Could not load stocks</Text>
                  <Text style={s.wvErrorSub}>Check your internet connection</Text>
                  <TouchableOpacity style={s.wvRetryBtn} onPress={() => Linking.openURL(STOCK_URL)}>
                    <Text style={s.wvRetryT}>Open in Browser</Text>
                  </TouchableOpacity>
                </View>
              )}
              injectedJavaScript={`
                (function() {
                  var st = document.createElement('style');
                  st.innerHTML = 'nav, footer, .navbar, header nav { display: none !important; } body { padding-top: 0 !important; margin-top: 0 !important; }';
                  document.head.appendChild(st);
                })();
                true;
              `}
              javaScriptEnabled
              domStorageEnabled
            />
          )}
        </View>
      )}

      {/* BOTTOM BAR */}
      <SafeAreaView edges={['bottom']} style={{backgroundColor:W}}>
        <View style={s.bottomBar}>
          <TouchableOpacity style={s.bItem} onPress={()=>setBTab('home')}>
            <Text style={[s.bIcon,(bTab==='home'||bTab==='stocks')&&{opacity:1}]}>🏠</Text>
            <Text style={[s.bLbl,(bTab==='home'||bTab==='stocks')&&{color:G,fontWeight:'800'}]}>Home</Text>
          </TouchableOpacity>
          <TouchableOpacity style={s.calcWrap} onPress={()=>setBTab('calc')}>
            <View style={[s.calcCirc, bTab==='calc'&&s.calcCircA]}>
              <Text style={{fontSize:26}}>🌿</Text>
            </View>
            <Text style={[s.bLbl,bTab==='calc'&&{color:G,fontWeight:'800'}]}>Calculator</Text>
          </TouchableOpacity>
          <TouchableOpacity style={s.bItem} onPress={()=>{setBTab('journal');setJSection('menu');}}>
            <Text style={[s.bIcon,bTab==='journal'&&{opacity:1}]}>📔</Text>
            <Text style={[s.bLbl,bTab==='journal'&&{color:G,fontWeight:'800'}]}>Journal</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>

      {/* AI CHATBOT MODAL */}
      <Modal visible={aiOpen} transparent animationType="none" onRequestClose={closeAI}>
        <KeyboardAvoidingView
          style={{flex:1}}
          behavior={Platform.OS==='ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={0}
        >
          <View style={{flex:1}}>
            <TouchableOpacity style={StyleSheet.absoluteFillObject} activeOpacity={1} onPress={closeAI}/>
            <Animated.View style={[s.sheet, {
              transform:[{translateY: slideAnim.interpolate({inputRange:[0,1],outputRange:[700,0]})}],
              opacity: slideAnim,
              height: SH * 0.82,
            }]}>
              <View style={s.handle}/>
              {/* Chat header */}
              <View style={[s.mHdr, {backgroundColor:'#1b2e1c', borderRadius:0, paddingHorizontal:16, paddingVertical:12, marginBottom:0}]}>
                <View style={{flexDirection:'row', alignItems:'center', gap:10}}>
                  <View style={{width:36,height:36,borderRadius:18,backgroundColor:G,alignItems:'center',justifyContent:'center'}}>
                    <Text style={{fontSize:18}}>🧠</Text>
                  </View>
                  <View>
                    <Text style={{fontSize:15,fontWeight:'900',color:W}}>Garden Horizons AI</Text>
                    <Text style={{fontSize:10,color:'#81c784'}}>Garden Horizons topics only</Text>
                  </View>
                </View>
                <TouchableOpacity style={[s.closeBtn,{backgroundColor:'rgba(255,255,255,0.15)'}]} onPress={closeAI}>
                  <Text style={{fontSize:13,color:W,fontWeight:'800'}}>✕</Text>
                </TouchableOpacity>
              </View>

              {/* Messages */}
              <ScrollView
                ref={chatScrollRef}
                style={{flex:1, backgroundColor:'#f0faf0'}}
                contentContainerStyle={{padding:14, gap:10, paddingBottom:8}}
                showsVerticalScrollIndicator={false}
                onContentSizeChange={() => chatScrollRef.current?.scrollToEnd({animated:true})}
              >
                {chatMsgs.map((msg, i) => (
                  <View key={i} style={{alignItems: msg.role==='user' ? 'flex-end' : 'flex-start'}}>
                    {msg.role==='model' && (
                      <View style={{flexDirection:'row', alignItems:'flex-end', gap:6, maxWidth:'85%'}}>
                        <View style={{width:26,height:26,borderRadius:13,backgroundColor:G,alignItems:'center',justifyContent:'center',marginBottom:2}}>
                          <Text style={{fontSize:13}}>🌱</Text>
                        </View>
                        <View style={{backgroundColor:W,borderRadius:16,borderBottomLeftRadius:4,padding:12,shadowColor:'#000',shadowOffset:{width:0,height:1},shadowOpacity:0.08,shadowRadius:3,elevation:1}}>
                          <Text style={{fontSize:13,color:TD,lineHeight:19}}>{msg.text}</Text>
                        </View>
                      </View>
                    )}
                    {msg.role==='user' && (
                      <View style={{backgroundColor:G,borderRadius:16,borderBottomRightRadius:4,padding:12,maxWidth:'85%'}}>
                        <Text style={{fontSize:13,color:W,lineHeight:19}}>{msg.text}</Text>
                      </View>
                    )}
                  </View>
                ))}
                {chatLoading && (
                  <View style={{alignItems:'flex-start'}}>
                    <View style={{flexDirection:'row', alignItems:'flex-end', gap:6}}>
                      <View style={{width:26,height:26,borderRadius:13,backgroundColor:G,alignItems:'center',justifyContent:'center'}}>
                        <Text style={{fontSize:13}}>🌱</Text>
                      </View>
                      <View style={{backgroundColor:W,borderRadius:16,borderBottomLeftRadius:4,padding:12}}>
                        <View style={{flexDirection:'row',gap:4,alignItems:'center'}}>
                          <ActivityIndicator size="small" color={G}/>
                          <Text style={{fontSize:12,color:TL}}>Thinking…</Text>
                        </View>
                      </View>
                    </View>
                  </View>
                )}
              </ScrollView>

              {/* Suggested questions */}
              {chatMsgs.length <= 1 && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{backgroundColor:'#f0faf0', maxHeight:44}} contentContainerStyle={{paddingHorizontal:14, paddingBottom:8, gap:8}}>
                  {['What crops are Legendary?','Best mutations to stack?','How is sell price calculated?','What is the Rarity Tier?'].map(q => (
                    <TouchableOpacity key={q}
                      style={{backgroundColor:GM,borderRadius:20,paddingHorizontal:12,paddingVertical:6,borderWidth:1,borderColor:G+'40'}}
                      onPress={() => {
                        const userMsg: ChatMsg = {role:'user', text:q};
                        const history = [...chatMsgs, userMsg];
                        setChatMsgs(history);
                        setChatLoading(true);
                        fetch(GEMINI_URL, {
                          method:'POST',
                          headers:{'Content-Type':'application/json'},
                          body: JSON.stringify({
                            system_instruction:{parts:[{text:GH_SYSTEM_PROMPT}]},
                            contents: history.map(m => ({role:m.role, parts:[{text:m.text}]})),
                          })
                        }).then(r=>r.json()).then(j=>{
                          const reply = j?.candidates?.[0]?.content?.parts?.[0]?.text ?? 'Sorry, I could not get a response. Please try again.';
                          setChatMsgs(p => [...p, {role:'model', text:reply}]);
                        }).catch(()=>{
                          setChatMsgs(p => [...p, {role:'model', text:'Connection error. Please check your internet and try again.'}]);
                        }).finally(()=>setChatLoading(false));
                      }}
                      activeOpacity={0.75}
                    >
                      <Text style={{fontSize:11,color:G,fontWeight:'600'}}>{q}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              )}

              {/* Input bar */}
              <SafeAreaView edges={['bottom']} style={{backgroundColor:W,borderTopWidth:1,borderTopColor:GM}}>
                <View style={{flexDirection:'row',alignItems:'center',padding:10,gap:8}}>
                  <TextInput
                    style={{flex:1,backgroundColor:'#f0faf0',borderRadius:22,paddingHorizontal:16,paddingVertical:10,fontSize:13,color:TD,borderWidth:1.5,borderColor:GM,maxHeight:80}}
                    placeholder="Ask about Garden Horizons…"
                    placeholderTextColor={TL}
                    value={chatInput}
                    onChangeText={setChatInput}
                    multiline
                    returnKeyType="send"
                    onSubmitEditing={() => {
                      if (!chatInput.trim() || chatLoading) return;
                      const userMsg: ChatMsg = {role:'user', text:chatInput.trim()};
                      const history = [...chatMsgs, userMsg];
                      setChatMsgs(history);
                      setChatInput('');
                      setChatLoading(true);
                      fetch(GEMINI_URL, {
                        method:'POST',
                        headers:{'Content-Type':'application/json'},
                        body: JSON.stringify({
                          system_instruction:{parts:[{text:GH_SYSTEM_PROMPT}]},
                          contents: history.map(m => ({role:m.role, parts:[{text:m.text}]})),
                        })
                      }).then(r=>r.json()).then(j=>{
                        const reply = j?.candidates?.[0]?.content?.parts?.[0]?.text ?? 'Sorry, I could not get a response.';
                        setChatMsgs(p => [...p, {role:'model', text:reply}]);
                      }).catch(()=>{
                        setChatMsgs(p => [...p, {role:'model', text:'Connection error. Please try again.'}]);
                      }).finally(()=>setChatLoading(false));
                    }}
                  />
                  <TouchableOpacity
                    style={{width:42,height:42,borderRadius:21,backgroundColor:chatInput.trim()&&!chatLoading?G:'#c8e6c9',alignItems:'center',justifyContent:'center'}}
                    disabled={!chatInput.trim()||chatLoading}
                    onPress={() => {
                      if (!chatInput.trim() || chatLoading) return;
                      const userMsg: ChatMsg = {role:'user', text:chatInput.trim()};
                      const history = [...chatMsgs, userMsg];
                      setChatMsgs(history);
                      setChatInput('');
                      setChatLoading(true);
                      fetch(GEMINI_URL, {
                        method:'POST',
                        headers:{'Content-Type':'application/json'},
                        body: JSON.stringify({
                          system_instruction:{parts:[{text:GH_SYSTEM_PROMPT}]},
                          contents: history.map(m => ({role:m.role, parts:[{text:m.text}]})),
                        })
                      }).then(r=>r.json()).then(j=>{
                        const reply = j?.candidates?.[0]?.content?.parts?.[0]?.text ?? 'Sorry, I could not get a response.';
                        setChatMsgs(p => [...p, {role:'model', text:reply}]);
                      }).catch(()=>{
                        setChatMsgs(p => [...p, {role:'model', text:'Connection error. Please try again.'}]);
                      }).finally(()=>setChatLoading(false));
                    }}
                    activeOpacity={0.8}
                  >
                    <Text style={{fontSize:18,color:W}}>↑</Text>
                  </TouchableOpacity>
                </View>
              </SafeAreaView>
            </Animated.View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* CROP DETAIL MODAL */}
      <Modal visible={!!detailE} transparent animationType="slide" onRequestClose={()=>setDetailE(null)}>
        <View style={{flex:1, justifyContent:'flex-end'}}>
          <TouchableOpacity style={[StyleSheet.absoluteFillObject,{backgroundColor:'rgba(0,0,0,0.48)'}]} activeOpacity={1} onPress={()=>setDetailE(null)}/>
          {detailE && (
            <View style={[s.sheet,{paddingBottom:0}]}>
              <View style={s.handle}/>
              {/* Header */}
              <View style={[s.mHdr,{marginBottom:4}]}>
                <View style={{flex:1}}>
                  <Text style={[s.mTitle,{fontSize:20}]}>{detailE.name}</Text>
                  <Text style={{fontSize:11,color:TL,marginTop:2}}>Full crop data point</Text>
                </View>
                <TouchableOpacity style={s.closeBtn} onPress={()=>setDetailE(null)}>
                  <Text style={{fontSize:13,color:G,fontWeight:'800'}}>✕</Text>
                </TouchableOpacity>
              </View>
              <ScrollView style={{maxHeight:SH*0.68}} contentContainerStyle={{paddingBottom:32,paddingHorizontal:16}} showsVerticalScrollIndicator={false}>
                {/* Sell price highlight */}
                <View style={{backgroundColor:G,borderRadius:16,padding:16,marginBottom:16,alignItems:'center'}}>
                  <Text style={{fontSize:10,color:'#a5d6a7',letterSpacing:2,fontWeight:'700'}}>ACTUAL SELL PRICE</Text>
                  <Text style={{fontSize:34,fontWeight:'900',color:W,marginTop:4}}>💰 {detailE.actualPrice.toLocaleString()}</Text>
                  <Text style={{fontSize:11,color:'#a5d6a7',marginTop:3}}>shillings</Text>
                </View>
                {/* Mutations breakdown */}
                <View style={{backgroundColor:'#1b2e1c',borderRadius:14,padding:14,marginBottom:14}}>
                  <Text style={{fontSize:10,color:'#81c784',letterSpacing:2,fontWeight:'700',marginBottom:10}}>🧬 MUTATIONS BREAKDOWN</Text>
                  {detailE.mutationNames && detailE.mutationNames.length > 0 ? (
                    <>
                      {detailE.mutationNames.map(mutName => {
                        const mutData = MUTATIONS.find(m => m.name === mutName);
                        const col = mutData ? MUT_C[mutData.rarity] : '#81c784';
                        return (
                          <View key={mutName} style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingVertical:6,borderBottomWidth:1,borderBottomColor:'rgba(255,255,255,0.07)'}}>
                            <View style={{flexDirection:'row',alignItems:'center',gap:8}}>
                              <Text style={{fontSize:15}}>{mutData?.weather ?? '✨'}</Text>
                              <View>
                                <Text style={{fontSize:13,fontWeight:'700',color:W}}>{mutName}</Text>
                                {mutData && <Text style={{fontSize:10,color:col,fontWeight:'600',marginTop:1}}>{mutData.rarity} · {mutData.trigger}</Text>}
                              </View>
                            </View>
                            <View style={{backgroundColor:col+'30',borderRadius:8,paddingHorizontal:10,paddingVertical:4,borderWidth:1,borderColor:col+'60'}}>
                              <Text style={{fontSize:13,fontWeight:'900',color:col}}>+{mutData?.value ?? '?'}×</Text>
                            </View>
                          </View>
                        );
                      })}
                      {/* Divider + Total */}
                      <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginTop:10,paddingTop:8,borderTopWidth:1.5,borderTopColor:'rgba(255,255,255,0.2)'}}>
                        <Text style={{fontSize:12,color:'#a5d6a7',fontWeight:'700'}}>1 (base) + {detailE.mutationNames.length} mutation{detailE.mutationNames.length!==1?'s':''}</Text>
                        <View style={{backgroundColor:G,borderRadius:10,paddingHorizontal:14,paddingVertical:6}}>
                          <Text style={{fontSize:16,fontWeight:'900',color:W}}>= ×{(1 + detailE.mutationSum).toFixed(2)}</Text>
                        </View>
                      </View>
                    </>
                  ) : (
                    <>
                      <Text style={{fontSize:11,color:'#81c784',marginBottom:8,lineHeight:16}}>Individual mutations were not recorded for this entry.
Only the total sum is available.</Text>
                      <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingTop:8,borderTopWidth:1,borderTopColor:'rgba(255,255,255,0.12)'}}>
                        <Text style={{fontSize:12,color:'#a5d6a7',fontWeight:'700'}}>Total applied</Text>
                        <View style={{backgroundColor:G,borderRadius:10,paddingHorizontal:14,paddingVertical:6}}>
                          <Text style={{fontSize:16,fontWeight:'900',color:W}}>×{(1 + detailE.mutationSum).toFixed(2)}</Text>
                        </View>
                      </View>
                    </>
                  )}
                </View>
                {/* Detail grid */}
                <View style={{flexDirection:'row',flexWrap:'wrap',gap:10,marginBottom:16}}>
                  {[
                    {icon:'⚖️',  label:'Actual Weight',  value:`${detailE.actualWeight} kg`},
                    {icon:'📦',  label:'Base Weight',    value:`${detailE.baseWeight} kg`},
                    {icon:'💵',  label:'Base Price',     value:detailE.basePrice.toLocaleString()},
                    {icon:'⭐',  label:'Rarity Tier',   value:`Tier ${detailE.rarityTier}`},
                    {icon:'🧬',  label:'Mutation Sum',  value:`×${detailE.mutationSum}`},
                    {icon:'🎨',  label:'Variant Mult',  value:`×${detailE.variantMult}`},
                  ].map(item => (
                    <View key={item.label} style={{width:'47%',backgroundColor:GL,borderRadius:12,padding:12,borderWidth:1.5,borderColor:GM}}>
                      <Text style={{fontSize:18,marginBottom:4}}>{item.icon}</Text>
                      <Text style={{fontSize:10,color:TL,fontWeight:'600',letterSpacing:0.5}}>{item.label.toUpperCase()}</Text>
                      <Text style={{fontSize:16,fontWeight:'800',color:TD,marginTop:2}}>{item.value}</Text>
                    </View>
                  ))}
                </View>
                {/* Weight ratio */}
                <View style={{backgroundColor:'#fff9c4',borderRadius:12,padding:12,borderWidth:1.5,borderColor:'#f9a825',marginBottom:10}}>
                  <Text style={{fontSize:11,color:'#e65100',fontWeight:'700'}}>⚡ WEIGHT RATIO</Text>
                  <Text style={{fontSize:15,fontWeight:'800',color:TD,marginTop:4}}>
                    {detailE.actualWeight}kg ÷ {detailE.baseWeight}kg = ×{(detailE.actualWeight/detailE.baseWeight).toFixed(2)}
                  </Text>
                </View>
                {/* Model prediction */}
                {mW && (() => {
                  const pred = predict(mW,detailE.basePrice,detailE.baseWeight,detailE.actualWeight,detailE.rarityTier,detailE.mutationSum,detailE.variantMult);
                  const acc2 = 100 - Math.abs(pred-detailE.actualPrice)/detailE.actualPrice*100;
                  return (
                    <View style={{backgroundColor:acc2>90?'#e8f5e9':'#fff3e0',borderRadius:12,padding:12,borderWidth:1.5,borderColor:acc2>90?GM:'#ffcc80'}}>
                      <Text style={{fontSize:11,fontWeight:'700',color:acc2>90?G:'#e65100'}}>🤖 MODEL PREDICTION</Text>
                      <Text style={{fontSize:15,fontWeight:'800',color:TD,marginTop:4}}>💰 {Math.round(pred).toLocaleString()} shillings</Text>
                      <Text style={{fontSize:12,color:acc2>90?G:'#e65100',fontWeight:'700',marginTop:3}}>{acc2.toFixed(1)}% accuracy vs actual</Text>
                    </View>
                  );
                })()}
              </ScrollView>
            </View>
          )}
        </View>
      </Modal>

      {/* ADD ENTRY MODAL */}
      <Modal visible={addMode} transparent animationType="none" onRequestClose={closeAdd}>
        <KeyboardAvoidingView
          style={{flex:1}}
          behavior={Platform.OS==='ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={0}
        >
          <View style={{flex:1}}>
            <TouchableOpacity style={[StyleSheet.absoluteFillObject, {backgroundColor:'rgba(0,0,0,0.52)'}]} activeOpacity={1} onPress={closeAdd}/>
            <Animated.View style={[s.sheet, {
              transform:[{translateY: addSlideAnim.interpolate({inputRange:[0,1],outputRange:[700,0]})}],
              opacity: addSlideAnim,
            }]}>
                <View style={s.handle}/>
                <View style={s.mHdr}>
                  <View>
                    <Text style={s.mTitle}>➕ New Data Point</Text>
                    <Text style={{fontSize:12,color:TL,marginTop:2}}>Pre-filled from {crop.emoji} {crop.name}</Text>
                  </View>
                  <TouchableOpacity style={s.closeBtn} onPress={closeAdd}>
                    <Text style={{fontSize:13,color:G,fontWeight:'800'}}>✕</Text>
                  </TouchableOpacity>
                </View>
                <ScrollView
                  style={{maxHeight: SH * 0.58}}
                  contentContainerStyle={{paddingBottom:8}}
                  showsVerticalScrollIndicator={false}
                  keyboardShouldPersistTaps="handled"
                >
                  {newE && (
                    <View>
                      <View style={s.sellPriceBlock}>
                        <Text style={s.sellPriceLbl}>💰 ACTUAL SELL PRICE</Text>
                        <Text style={s.sellPriceHint}>Enter what the game showed — all other fields are pre-filled from your calculator</Text>
                        <TextInput
                          style={s.sellPriceInput}
                          value={newE.actualPrice > 0 ? String(newE.actualPrice) : ''}
                          onChangeText={v => setNewE(p => p ? {...p, actualPrice: parseInt(v.replace(/[^0-9]/g,''))||0} : p)}
                          keyboardType="numeric"
                          placeholder="e.g. 70574"
                          placeholderTextColor="#a5d6a7"
                          autoFocus
                        />
                      </View>
                      <Text style={{fontSize:12,fontWeight:'700',color:TM,marginBottom:10,marginTop:14,paddingHorizontal:2}}>Other fields (editable):</Text>
                      {[
                        {label:'Crop Name',             key:'name',         kb:'default'},
                        {label:'⚖️ Actual Weight (kg)', key:'actualWeight', kb:'decimal-pad'},
                        {label:'🧬 Mutation Sum',        key:'mutationSum',  kb:'decimal-pad'},
                        {label:'🎨 Variant Multiplier',  key:'variantMult',  kb:'decimal-pad'},
                        {label:'📦 Base Price',           key:'basePrice',   kb:'numeric'},
                        {label:'⭐ Rarity Tier (1-5)',   key:'rarityTier',  kb:'numeric'},
                      ].map(f => (
                        <View key={f.key} style={s.eRow}>
                          <Text style={s.eLabel}>{f.label}</Text>
                          <TextInput
                            style={s.eInput}
                            value={String((newE as any)[f.key] ?? '')}
                            onChangeText={v => setNewE(p => p ? {...p, [f.key]: f.kb==='default' ? v : f.kb==='numeric' ? parseInt(v)||0 : parseFloat(v)||0} : p)}
                            keyboardType={f.kb as any}
                          />
                        </View>
                      ))}
                    </View>
                  )}
                </ScrollView>
                <SafeAreaView edges={['bottom']} style={{backgroundColor:W}}>
                  <View style={[s.eBtns, {paddingTop:12, paddingBottom:10}]}>
                    <TouchableOpacity
                      style={[s.saveBtn, {flex:1}, (!newE||newE.actualPrice<=0) && {opacity:0.4}]}
                      onPress={()=>{ if(newE && newE.actualPrice>0){ setTData(p=>[...p,newE]); supabase.from('GH Data').insert(entryToRow(newE)).then(); closeAdd(); } }}
                      disabled={!newE||newE.actualPrice<=0}
                    >
                      <Text style={{fontSize:15,fontWeight:'900',color:W}}>✓  Add to Model</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[s.cancelBtn, {flex:1}]} onPress={closeAdd}>
                      <Text style={{fontSize:15,fontWeight:'800',color:G}}>Cancel</Text>
                    </TouchableOpacity>
                  </View>
                </SafeAreaView>
            </Animated.View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

// ─── CLOCK UNIT ───────────────────────────────────────────────────────────────
function ClockUnit({ value, label }: { value: string; label: string }) {
  return (
    <View style={cu.wrap}>
      <View style={cu.box}>
        <Text style={cu.digit}>{value}</Text>
      </View>
      <Text style={cu.lbl}>{label}</Text>
    </View>
  );
}
const cu = StyleSheet.create({
  wrap:  {alignItems:'center', gap:6},
  box:   {backgroundColor:'rgba(0,0,0,0.22)', borderRadius:12, paddingHorizontal:12, paddingVertical:10, minWidth:58, alignItems:'center'},
  digit: {fontSize:30, fontWeight:'900', color:W, letterSpacing:1, includeFontPadding:false},
  lbl:   {fontSize:8, color:'rgba(255,255,255,0.55)', fontWeight:'700', letterSpacing:1.5},
});

// ─── MPILL ────────────────────────────────────────────────────────────────────
function MPill({l,v}:{l:string,v:string}){
  return (
    <View style={{backgroundColor:'rgba(255,255,255,0.18)',borderRadius:10,paddingHorizontal:8,paddingVertical:4,alignItems:'center',minWidth:68}}>
      <Text style={{fontSize:8,color:'#a5d6a7',letterSpacing:1}}>{l}</Text>
      <Text style={{fontSize:12,fontWeight:'800',color:W,marginTop:1}}>{v}</Text>
    </View>
  );
}

// ─── STYLES ───────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  safe:         {flex:1, backgroundColor:'#f0faf0'},
  header:       {flexDirection:'row', alignItems:'center', justifyContent:'space-between', paddingHorizontal:16, paddingVertical:12, backgroundColor:W, borderBottomWidth:1, borderBottomColor:GM},
  hL:           {flexDirection:'row', alignItems:'center', gap:10},
  hTitle:       {fontSize:17, fontWeight:'800', color:G},
  hSub:         {fontSize:10, color:TL, marginTop:1},
  aiBtn:        {backgroundColor:G, borderRadius:20, paddingHorizontal:14, paddingVertical:7},
  aiBtnT:       {fontSize:13, fontWeight:'800', color:W},

  priceCard:    {backgroundColor:G, marginHorizontal:14, marginTop:12, borderRadius:18, padding:16, elevation:5, shadowColor:G, shadowOffset:{width:0,height:3}, shadowOpacity:0.3, shadowRadius:8},
  priceInner:   {flexDirection:'row', alignItems:'center', gap:12},
  pLab:         {fontSize:9, color:'#a5d6a7', letterSpacing:2, fontWeight:'700'},
  pMain:        {fontSize:26, fontWeight:'900', color:W, marginTop:3},
  pRange:       {fontSize:11, color:'#a5d6a7', marginTop:2},
  pAcc:         {fontSize:9, color:'#81c784', marginTop:3},
  ph:           {alignItems:'center', paddingVertical:8},
  phT:          {fontSize:13, color:'#a5d6a7', fontWeight:'600'},

  innerBar:     {backgroundColor:W, borderBottomWidth:1, borderBottomColor:GM, paddingTop:6},
  innerTabs:    {flexDirection:'row', paddingHorizontal:14, gap:4, justifyContent:'center'},
  iTab:         {flexDirection:'row', alignItems:'center', gap:5, paddingHorizontal:14, paddingVertical:8, borderRadius:20, position:'relative'},
  iTabA:        {backgroundColor:GL},
  iTabIco:      {fontSize:14},
  iTabT:        {fontSize:12, fontWeight:'600', color:TM},
  iTabTA:       {color:G, fontWeight:'800'},
  iBadge:       {position:'absolute', top:2, right:2, backgroundColor:'#e53935', borderRadius:8, minWidth:15, height:15, alignItems:'center', justifyContent:'center', paddingHorizontal:2},
  iBadgeT:      {fontSize:8, color:W, fontWeight:'900'},

  filterRow:    {flexDirection:'row', alignItems:'center', gap:8, paddingHorizontal:14, paddingBottom:8, paddingTop:6},
  searchBox:    {flex:1, flexDirection:'row', alignItems:'center', backgroundColor:'#f0faf0', borderRadius:10, borderWidth:1.5, borderColor:GM, paddingHorizontal:10, height:36},
  searchIn:     {flex:1, fontSize:13, color:TD, padding:0},
  fBtn:         {flexDirection:'row', alignItems:'center', gap:4, backgroundColor:G, borderRadius:10, paddingHorizontal:12, paddingVertical:7},
  fBtnT:        {fontSize:12, fontWeight:'700', color:W},
  fMenu:        {position:'absolute', top:186, right:14, backgroundColor:W, borderRadius:14, borderWidth:1.5, borderColor:GM, zIndex:100, minWidth:150, shadowColor:'#000', shadowOffset:{width:0,height:4}, shadowOpacity:0.12, shadowRadius:8, elevation:10},
  fMI:          {flexDirection:'row', alignItems:'center', paddingHorizontal:16, paddingVertical:12, gap:10, borderBottomWidth:1, borderBottomColor:GM+'50'},
  fDot:         {width:8, height:8, borderRadius:4},
  fMIT:         {flex:1, fontSize:13, color:TM, fontWeight:'600'},

  scroll:       {flex:1},
  scrollC:      {paddingHorizontal:14, paddingTop:14, paddingBottom:20},

  cropGrid:     {flexDirection:'row', flexWrap:'wrap', gap:10},
  cropCard:     {width:'30%', alignItems:'center', padding:10, borderRadius:14, borderWidth:2, borderColor:GM, backgroundColor:W, position:'relative'},
  tbaBadge:     {position:'absolute', top:4, right:4, backgroundColor:'#fff9c4', borderRadius:4, paddingHorizontal:3, paddingVertical:1},
  aDot:         {position:'absolute', top:5, left:5, width:7, height:7, borderRadius:4},
  cName:        {fontSize:11, fontWeight:'700', color:TD, marginTop:4, textAlign:'center'},
  cRar:         {fontSize:9, fontWeight:'600', marginTop:2},

  infoBanner:   {backgroundColor:GL, borderRadius:12, padding:12, marginBottom:12, borderWidth:1, borderColor:GM},
  mutSum:       {flexDirection:'row', alignItems:'center', backgroundColor:W, borderRadius:12, padding:14, marginBottom:12, borderWidth:2, borderColor:G},
  clearBtn:     {backgroundColor:GL, borderRadius:8, paddingHorizontal:14, paddingVertical:8},
  mutRow:       {flexDirection:'row', alignItems:'center', backgroundColor:W, borderRadius:12, padding:12, marginBottom:8, borderWidth:1.5, borderColor:GM, gap:10},
  mutChk:       {width:24, height:24, borderRadius:7, borderWidth:2, borderColor:GM, alignItems:'center', justifyContent:'center', flexShrink:0},
  mutName:      {fontSize:14, fontWeight:'700', color:TD},
  coBadge:      {backgroundColor:'#fff3e0', borderRadius:4, paddingHorizontal:5, paddingVertical:1},
  mutBadge:     {borderRadius:8, paddingHorizontal:10, paddingVertical:6, borderWidth:1.5, flexShrink:0},
  mutBadgeT:    {fontSize:14, fontWeight:'800'},

  secT:         {fontSize:14, fontWeight:'800', color:TD, marginBottom:10},
  weightCard:   {backgroundColor:W, borderRadius:14, padding:16, borderWidth:1.5, borderColor:GM, flexDirection:'row', alignItems:'center', gap:12},
  weightIn:     {flex:1, fontSize:36, fontWeight:'900', color:G, textAlign:'center', padding:0},
  optCard:      {flex:1, alignItems:'center', padding:12, borderRadius:12, borderWidth:1.5, borderColor:GM, backgroundColor:W},
  optCardA:     {borderColor:G, backgroundColor:GL},
  optName:      {fontSize:12, fontWeight:'700', color:TD, marginTop:4},
  optVal:       {fontSize:13, color:TM, marginTop:2},

  bottomBar:    {flexDirection:'row', alignItems:'flex-end', backgroundColor:W, borderTopWidth:1, borderTopColor:GM, paddingTop:8, paddingBottom:6, paddingHorizontal:30},
  bItem:        {flex:1, alignItems:'center', gap:3},
  bIcon:        {fontSize:22, opacity:0.38},
  bLbl:         {fontSize:10, color:TL, fontWeight:'600'},
  calcWrap:     {flex:1, alignItems:'center', marginTop:-20},
  calcCirc:     {width:62, height:62, borderRadius:31, backgroundColor:W, borderWidth:3, borderColor:GM, alignItems:'center', justifyContent:'center', shadowColor:G, shadowOffset:{width:0,height:3}, shadowOpacity:0.2, shadowRadius:6, elevation:6},
  calcCircA:    {backgroundColor:G, borderColor:G},

  overlay:      {flex:1, backgroundColor:'rgba(0,0,0,0.52)', justifyContent:'flex-end'},
  sheet:        {position:'absolute', bottom:0, left:0, right:0, backgroundColor:W, borderTopLeftRadius:24, borderTopRightRadius:24, paddingTop:12, paddingHorizontal:16, maxHeight:'90%'},
  handle:       {width:40, height:4, backgroundColor:GM, borderRadius:2, alignSelf:'center', marginBottom:14},
  mHdr:         {flexDirection:'row', justifyContent:'space-between', alignItems:'flex-start', marginBottom:14},
  mTitle:       {fontSize:18, fontWeight:'900', color:G},
  closeBtn:     {width:30, height:30, borderRadius:15, backgroundColor:GL, alignItems:'center', justifyContent:'center'},

  eCard:        {backgroundColor:'#f8fdf8', borderRadius:14, padding:14, marginBottom:10, borderWidth:1.5, borderColor:GM},
  eTitle:       {fontSize:14, fontWeight:'800', color:G, marginBottom:12},
  eRow:         {flexDirection:'row', alignItems:'center', justifyContent:'space-between', marginBottom:10},
  eLabel:       {fontSize:12, color:TM, flex:1},
  eInput:       {backgroundColor:W, borderRadius:8, borderWidth:1.5, borderColor:GM, paddingHorizontal:12, paddingVertical:7, fontSize:14, fontWeight:'700', color:TD, minWidth:110, textAlign:'right'},
  eInputHL:     {borderColor:G, borderWidth:2.5, color:G, fontSize:16},
  eBtns:        {flexDirection:'row', gap:10, marginTop:10},
  saveBtn:      {flex:1, backgroundColor:G, borderRadius:10, paddingVertical:11, alignItems:'center'},
  cancelBtn:    {flex:1, backgroundColor:GL, borderRadius:10, paddingVertical:11, alignItems:'center'},
  eName:        {fontSize:14, fontWeight:'800', color:TD},
  eDetail:      {fontSize:11, color:TM, marginTop:3},
  editBtn:      {width:34, height:34, borderRadius:10, backgroundColor:GL, alignItems:'center', justifyContent:'center'},
  delBtn:       {width:34, height:34, borderRadius:10, backgroundColor:'#ffebee', alignItems:'center', justifyContent:'center'},

  sellPriceBlock: {backgroundColor:G, borderRadius:14, padding:16, marginBottom:14},
  sellPriceLbl:   {fontSize:10, color:'#a5d6a7', letterSpacing:2, fontWeight:'700', marginBottom:4},
  sellPriceHint:  {fontSize:11, color:'#81c784', marginBottom:10},
  sellPriceInput: {backgroundColor:'rgba(255,255,255,0.15)', borderRadius:10, paddingHorizontal:16, paddingVertical:12, fontSize:28, fontWeight:'900', color:W, textAlign:'center'},

  addBtn:       {borderRadius:14, borderWidth:2, borderColor:G, borderStyle:'dashed', paddingVertical:18, paddingHorizontal:16, alignItems:'center', marginTop:4},
  addPinnedBtn: {marginHorizontal:0, marginTop:10, marginBottom:4, backgroundColor:G, borderRadius:14, paddingVertical:14, alignItems:'center'},
  addPinnedBtnT:{fontSize:14, fontWeight:'900', color:W, letterSpacing:0.3},
  homeCard:     {backgroundColor:W, borderRadius:14, padding:16, marginBottom:12, borderWidth:1.5, borderColor:GM},
  homeCardT:    {fontSize:15, fontWeight:'800', color:G, marginBottom:8},
  homeCardL:    {fontSize:13, color:TM, marginBottom:4},
  jPH:          {backgroundColor:W, borderRadius:18, padding:30, alignItems:'center', borderWidth:2, borderColor:GM, borderStyle:'dashed'},

  // ── dashboard ──────────────────────────────────────────────────────────────
  dashHdr:         {flexDirection:'row', alignItems:'center', justifyContent:'space-between', backgroundColor:W, borderRadius:18, padding:18, marginBottom:20, borderWidth:1.5, borderColor:GM, elevation:2, shadowColor:G, shadowOffset:{width:0,height:2}, shadowOpacity:0.08, shadowRadius:6},
  dashHdrLeft:     {flex:1},
  dashTitle:       {fontSize:22, fontWeight:'900', color:G, letterSpacing:-0.3},
  dashSub:         {fontSize:12, color:TL, marginTop:3, fontWeight:'500'},
  dashBadge:       {width:48, height:48, borderRadius:24, backgroundColor:GL, alignItems:'center', justifyContent:'center', borderWidth:1.5, borderColor:GM},
  dashBadgeEmoji:  {fontSize:22},

  secBlock:        {marginBottom:8},
  secTitleRow:     {flexDirection:'row', alignItems:'center', gap:8},
  secAccent:       {width:3, height:14, borderRadius:2, backgroundColor:G},
  secTitleT:       {fontSize:10, fontWeight:'800', color:TM, letterSpacing:1.5},
  secCaption:      {fontSize:10, color:TL, marginTop:3, marginLeft:11},
  sectionTitle:    {fontSize:15, fontWeight:'800', color:TD, marginBottom:10},

  clockCard:       {backgroundColor:G, borderRadius:20, paddingHorizontal:20, paddingTop:18, paddingBottom:16, marginBottom:20, elevation:4, shadowColor:G, shadowOffset:{width:0,height:4}, shadowOpacity:0.28, shadowRadius:10},
  clockEvery:      {fontSize:11, color:'rgba(255,255,255,0.65)', fontWeight:'600', marginBottom:16, textAlign:'center', letterSpacing:0.3},
  clockRow:        {flexDirection:'row', alignItems:'center', justifyContent:'center', gap:4, marginBottom:16},
  clockColon:      {fontSize:28, fontWeight:'900', color:'rgba(255,255,255,0.5)', lineHeight:52, includeFontPadding:false},
  cdFooter:        {backgroundColor:'rgba(0,0,0,0.18)', borderRadius:10, paddingHorizontal:14, paddingVertical:8, alignItems:'center', marginTop:4},
  cdFooterT:       {fontSize:11, color:'rgba(255,255,255,0.8)', fontWeight:'700'},
  liveRow:         {flexDirection:'row', alignItems:'center', justifyContent:'center', gap:12, marginBottom:16, paddingVertical:8},
  livePulse:       {width:12, height:12, borderRadius:6, backgroundColor:W},
  liveText:        {fontSize:26, fontWeight:'900', color:W, letterSpacing:4},

  // ── dashboard stock teaser ─────────────────────────────────────────────────
  stockTeaser:     {flexDirection:'row', alignItems:'center', backgroundColor:W, borderRadius:16, borderWidth:1.5, borderColor:GM, padding:16, marginBottom:4, elevation:1, shadowColor:'#000', shadowOffset:{width:0,height:1}, shadowOpacity:0.06, shadowRadius:4},
  stockTeaserL:    {flex:1, gap:6},
  stockTeaserChip: {flexDirection:'row', alignItems:'center', gap:5, backgroundColor:GL, borderRadius:8, paddingHorizontal:8, paddingVertical:3, alignSelf:'flex-start', borderWidth:1, borderColor:GM},
  stockTeaserDot:  {width:6, height:6, borderRadius:3, backgroundColor:'#4caf50'},
  stockTeaserChipT:{fontSize:9, fontWeight:'900', color:G, letterSpacing:1},
  stockTeaserTitle:{fontSize:15, fontWeight:'800', color:TD},
  stockTeaserSub:  {fontSize:10, color:TL},
  stockTeaserArrow:{fontSize:28},

  // ── webview stocks screen ─────────────────────────────────────────────────
  wvScreen:        {flex:1, backgroundColor:'#f0faf0'},
  wvHdr:           {flexDirection:'row', alignItems:'center', justifyContent:'space-between', paddingHorizontal:12, paddingVertical:10, backgroundColor:W, borderBottomWidth:1, borderBottomColor:GM, gap:8},
  wvHdrL:          {flexDirection:'row', alignItems:'center', gap:8, flex:1},
  wvBackBtn:       {backgroundColor:GL, borderRadius:10, paddingHorizontal:10, paddingVertical:6, borderWidth:1, borderColor:GM},
  wvBackBtnT:      {fontSize:12, fontWeight:'800', color:G},
  wvLiveChip:      {flexDirection:'row', alignItems:'center', gap:5, backgroundColor:GL, borderRadius:8, paddingHorizontal:8, paddingVertical:4, borderWidth:1, borderColor:GM},
  wvLiveDot:       {width:7, height:7, borderRadius:4, backgroundColor:'#4caf50'},
  wvLiveT:         {fontSize:9, fontWeight:'900', color:G, letterSpacing:1},
  wvTitle:         {fontSize:15, fontWeight:'800', color:TD},
  wvSub:           {fontSize:10, color:TL, marginTop:1},
  wvExtBtn:        {backgroundColor:G, borderRadius:10, paddingHorizontal:12, paddingVertical:6},
  wvExtBtnT:       {fontSize:11, fontWeight:'800', color:W},
  wvLoading:       {position:'absolute' as any, top:0, left:0, right:0, bottom:0, alignItems:'center', justifyContent:'center', backgroundColor:'#f0faf0', gap:12},
  wvLoadingT:      {fontSize:13, color:TM, fontWeight:'600'},
  wvError:         {flex:1, alignItems:'center', justifyContent:'center', padding:30, backgroundColor:'#f0faf0', gap:6},
  wvErrorT:        {fontSize:15, fontWeight:'800', color:TD},
  wvErrorSub:      {fontSize:12, color:TL, marginBottom:14},
  wvRetryBtn:      {backgroundColor:G, borderRadius:12, paddingHorizontal:24, paddingVertical:11},
  wvRetryT:        {fontSize:13, fontWeight:'800', color:W},
  wvWebFallback:   {flex:1, alignItems:'center', justifyContent:'center', padding:32, gap:10},
  wvWebFallbackTitle:{fontSize:20, fontWeight:'900', color:TD},
  wvWebFallbackSub:{fontSize:13, color:TL, textAlign:'center', lineHeight:20, marginBottom:6},
  wvDiscordRow:    {flexDirection:'row', gap:10, marginTop:6, flexWrap:'wrap' as any, justifyContent:'center'},
  wvDiscordBtn:    {backgroundColor:GL, borderRadius:10, paddingHorizontal:14, paddingVertical:9, borderWidth:1, borderColor:GM},
  wvDiscordBtnT:   {fontSize:11, fontWeight:'700', color:G},

  refCard:         {backgroundColor:W, borderRadius:16, borderWidth:1.5, borderColor:GM, overflow:'hidden', marginBottom:4},
  refRow:          {flexDirection:'row', alignItems:'center', paddingHorizontal:14, paddingVertical:11, borderBottomWidth:1, borderBottomColor:GL, gap:10},
  refRarDot:       {width:6, height:6, borderRadius:3, flexShrink:0},
  refEmoji:        {fontSize:17, width:26, textAlign:'center'},
  refName:         {fontSize:12, fontWeight:'700', color:TD, flex:1},
  refRarity:       {fontSize:10, fontWeight:'700', marginRight:4},
  refBase:         {fontSize:10, color:TL, fontWeight:'500'},

  // ── youtube ───────────────────────────────────────────────────────────────────
  // inline player (inside scroll)
  ytInlineBox:     {borderRadius:16, overflow:'hidden', marginBottom:12, backgroundColor:'#000', borderWidth:2, borderColor:G, width: SW * 0.88, alignSelf:'center' as any},
  ytInlineWv:      {width: SW * 0.88, height: Math.round(SW * 0.88 * 9/16)},
  ytInlineLoader:  {flex:1, backgroundColor:'#000', alignItems:'center' as any, justifyContent:'center' as any},
  ytInlineClose:   {backgroundColor:'#111', paddingVertical:9, alignItems:'center' as any},
  ytInlineCloseT:  {color:'#ccc', fontSize:12, fontWeight:'700'},
  // search
  ytSearchRow:       {flexDirection:'row', gap:8, marginBottom:12},
  ytSearchInput:     {flex:1, backgroundColor:W, borderRadius:12, borderWidth:1.5, borderColor:GM, paddingHorizontal:14, paddingVertical:10, fontSize:13, color:TD},
  ytSearchBtn:       {backgroundColor:G, borderRadius:12, width:46, alignItems:'center' as any, justifyContent:'center' as any},
  ytSearchBtnT:      {fontSize:20},
  // featured
  ytFeatCard:        {borderRadius:18, overflow:'hidden', marginBottom:12, backgroundColor:W, borderWidth:2, borderColor:GM},
  ytFeatCardActive:  {borderColor:G, borderWidth:2},
  ytFeatBadge:       {position:'absolute' as any, top:10, left:10, zIndex:3, backgroundColor:G, borderRadius:8, paddingHorizontal:10, paddingVertical:4},
  ytFeatBadgeT:      {fontSize:11, fontWeight:'900', color:W},
  ytFeatThumb:       {width:'100%' as any, height:200, backgroundColor:GM},
  ytFeatPlayBtn:     {position:'absolute' as any, top:70, alignSelf:'center' as any, width:56, height:56, borderRadius:28, backgroundColor:'rgba(0,0,0,0.55)', alignItems:'center' as any, justifyContent:'center' as any, zIndex:2},
  ytFeatInfo:        {padding:12},
  ytFeatTitle:       {fontSize:14, fontWeight:'900', color:TD, lineHeight:20, marginBottom:4},
  ytFeatChannel:     {fontSize:11, color:G, fontWeight:'700'},
  // list
  ytLoadBox:         {backgroundColor:W, borderRadius:14, borderWidth:1.5, borderColor:GM, padding:24, alignItems:'center' as any, flexDirection:'row', gap:12, marginBottom:8},
  ytLoadT:           {fontSize:13, color:TM},
  ytErrBox:          {backgroundColor:'#fff3e0', borderRadius:14, borderWidth:1.5, borderColor:'#ffe0b2', padding:16, marginBottom:8},
  ytErrT:            {fontSize:12, color:'#e65100', fontWeight:'700'},
  ytCard:            {flexDirection:'row', backgroundColor:W, borderRadius:16, borderWidth:1.5, borderColor:GM, marginBottom:10, overflow:'hidden', alignItems:'center' as any},
  ytCardActive:      {borderColor:G, borderWidth:2, backgroundColor:'#f0faf0'},
  ytThumb:           {width:110, height:62, backgroundColor:GM, flexShrink:0},
  ytPlayOverlay:     {position:'absolute' as any, left:36, top:16, width:30, height:30, borderRadius:15, backgroundColor:'rgba(0,0,0,0.45)', alignItems:'center' as any, justifyContent:'center' as any},
  ytInfo:            {flex:1, padding:10, gap:4},
  ytTitle:           {fontSize:12, fontWeight:'800', color:TD, lineHeight:17},
  ytMeta:            {flexDirection:'row', justifyContent:'space-between', alignItems:'center', marginTop:2},
  ytChannel:         {fontSize:10, color:G, fontWeight:'700'},
  ytDate:            {fontSize:10, color:TL},
  ytArrow:           {fontSize:22, color:TL, paddingRight:10, fontWeight:'300'},

  // ── journal / data ────────────────────────────────────────────────────────────
  journalHdr:      {marginBottom:16},
  journalTitle:    {fontSize:22, fontWeight:'900', color:G},
  journalSub:      {fontSize:12, color:TL, marginTop:4},

  // menu grid
  jMenuGrid:       {flexDirection:'row', flexWrap:'wrap', gap:12, marginBottom:4},
  jMenuCard:       {width:(SW-28-12)/2, backgroundColor:W, borderRadius:18, borderWidth:1.5, borderColor:GM, padding:16, alignItems:'flex-start', gap:8},
  jMenuCardFull:   {width:'100%' as any, flexDirection:'row', alignItems:'center', gap:12},
  jMenuIcon:       {width:52, height:52, borderRadius:16, alignItems:'center', justifyContent:'center'},
  jMenuCardTitle:  {fontSize:15, fontWeight:'900', color:TD},
  jMenuCardSub:    {fontSize:11, color:TM, lineHeight:16},
  jMenuBadge:      {borderRadius:8, paddingHorizontal:8, paddingVertical:3, marginTop:4},
  jMenuBadgeT:     {fontSize:11, fontWeight:'800'},

  // back + section tag
  jBackBtn:        {flexDirection:'row', alignItems:'center', marginBottom:14, alignSelf:'flex-start' as any},
  jBackBtnT:       {fontSize:13, fontWeight:'800', color:G},
  jSectionTag:     {flexDirection:'row', alignItems:'center', gap:6, paddingHorizontal:10, paddingVertical:5, borderRadius:8, borderWidth:1, marginBottom:8, alignSelf:'flex-start' as any},
  jSectionDot:     {width:7, height:7, borderRadius:4},
  jSectionTagT:    {fontSize:11, fontWeight:'800'},

  // mutation cards
  jMutCard:        {backgroundColor:W, borderRadius:14, borderWidth:1.5, borderColor:GM, borderLeftWidth:4, padding:14, marginBottom:10},
  jMutName:        {fontSize:14, fontWeight:'900', color:TD},
  jMutTrigger:     {fontSize:11, color:TM, marginTop:1},
  jMutRarBadge:    {borderRadius:6, paddingHorizontal:6, paddingVertical:2},
  jMutRarT:        {fontSize:10, fontWeight:'800'},
  jMutMult:        {borderRadius:10, borderWidth:1, paddingHorizontal:10, paddingVertical:5, alignItems:'center'},
  jMutMultT:       {fontSize:16, fontWeight:'900'},
  jMutDesc:        {fontSize:11, color:TM, lineHeight:17},
  jMutCombo:       {fontSize:11, color:'#9c27b0', fontWeight:'700', marginTop:5},

  jStatsRow:       {flexDirection:'row', gap:10, marginBottom:14},
  jStatCard:       {flex:1, backgroundColor:W, borderRadius:14, borderWidth:1.5, borderColor:GM, padding:12, alignItems:'center'},
  jStatNum:        {fontSize:22, fontWeight:'900', color:G},
  jStatLbl:        {fontSize:10, color:TL, fontWeight:'600', marginTop:2},

  exportBtn:       {flexDirection:'row', alignItems:'center', backgroundColor:G, borderRadius:16, padding:16, marginBottom:14, gap:12},
  exportBtnIcon:   {fontSize:24},
  exportBtnTitle:  {fontSize:14, fontWeight:'900', color:W},
  exportBtnSub:    {fontSize:11, color:'rgba(255,255,255,0.75)', marginTop:2},

  jTableHeader:    {flexDirection:'row', backgroundColor:GL, borderRadius:10, paddingHorizontal:12, paddingVertical:8, borderWidth:1, borderColor:GM, marginBottom:2},
  jTableHCell:     {flex:1, fontSize:10, fontWeight:'800', color:G, textTransform:'uppercase' as any},
  jTableRow:       {flexDirection:'row', paddingHorizontal:12, paddingVertical:10, borderBottomWidth:1, borderBottomColor:GL, backgroundColor:W},
  jTableCell:      {flex:1, fontSize:11, color:TM},

  jEmpty:          {backgroundColor:W, borderRadius:16, borderWidth:1.5, borderColor:GM, padding:28, alignItems:'center', marginTop:8},
  jEmptyT:         {fontSize:15, fontWeight:'800', color:TD, marginBottom:6},
  jEmptyS:         {fontSize:12, color:TL, textAlign:'center', lineHeight:18},

  jPHCard:             {backgroundColor:W, borderRadius:18, padding:28, alignItems:'center', borderWidth:1.5, borderColor:GM, marginBottom:16},
  jPHTitle:        {fontSize:18, fontWeight:'900', color:TD, marginBottom:8},
  jPHBody:         {fontSize:13, color:TM, textAlign:'center', lineHeight:20},
  jFeatureRow:     {flexDirection:'row', alignItems:'center', backgroundColor:W, borderRadius:14, padding:16, marginBottom:10, borderWidth:1.5, borderColor:GM, gap:14},
  jFeatureIcon:    {width:44, height:44, borderRadius:22, backgroundColor:GL, alignItems:'center', justifyContent:'center', flexShrink:0, borderWidth:1, borderColor:GM},
  jFeatureTitle:   {fontSize:13, fontWeight:'800', color:TD, marginBottom:3},
  jFeatureDesc:    {fontSize:11, color:TM, lineHeight:16},
});

