import { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import {
  View, Text, Image, ScrollView, TouchableOpacity, StyleSheet,
  StatusBar, TextInput, Modal, Animated, Dimensions,
  GestureResponderEvent, Linking, ActivityIndicator, Platform, KeyboardAvoidingView,
  RefreshControl
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Print from 'expo-print';
import { supabase } from '../../lib/supabase';
import * as Sharing from 'expo-sharing';
import Svg, { Circle as SvgCircle } from 'react-native-svg';
import * as Notifications from 'expo-notifications';

const SW = Dimensions.get('window').width;
const SH = Dimensions.get('window').height;

// ─── PLANT IMAGE MAP ──────────────────────────────────────────────────────────
const PLANT_IMAGES: Record<string, any> = {
  'Apple':          require('../../assets/images/PLANTS/Apple.png'),
  'Bamboo':         require('../../assets/images/PLANTS/Bamboo.png'),
  'Banana':         require('../../assets/images/PLANTS/Banana.png'),
  'Beetroot':       require('../../assets/images/PLANTS/Beetroot.png'),
  'Bell Pepper':    require('../../assets/images/PLANTS/Bell Pepper.png'),
  'Biohazard Melon':require('../../assets/images/PLANTS/Biohazard melon.png'),
  'Birch':          require('../../assets/images/PLANTS/Birch.png'),
  'Cabbage':        require('../../assets/images/PLANTS/cabbage.png'),
  'Carrot':         require('../../assets/images/PLANTS/Carrot.png'),
  'Cherry':         require('../../assets/images/PLANTS/cherry.png'),
  'Corn':           require('../../assets/images/PLANTS/Corn.png'),
  'Dandelion':      require('../../assets/images/PLANTS/Dandelion.png'),
  'Dawn Blossom':   require('../../assets/images/PLANTS/Dawn Blossom.png'),
  'Dawn Fruit':     require('../../assets/images/PLANTS/Dawn Fruit.png'),
  'Emberpine':      require('../../assets/images/PLANTS/Emberpine.png'),
  'Emberwood':      require('../../assets/images/PLANTS/emberwood.png'),
  'Goldenberry':    require('../../assets/images/PLANTS/Goldenberry.png'),
  'Lablush Berry':  require('../../assets/images/PLANTS/Lablush Berry.png'),
  'Mango':          require('../../assets/images/PLANTS/Mango.png'),
  'Mushroom':       require('../../assets/images/PLANTS/Mushroom.png'),
  'Octobranch':     require('../../assets/images/PLANTS/Octobranch.png'),
  'Olive':          require('../../assets/images/PLANTS/Olive.png'),
  'Onion':          require('../../assets/images/PLANTS/Onion.png'),
  'Orange':         require('../../assets/images/PLANTS/Orange.png'),
  'Plum':           require('../../assets/images/PLANTS/Plum.png'),
  'Potato':         require('../../assets/images/PLANTS/Potato.png'),
  'Radiant Petal':  require('../../assets/images/PLANTS/Radiant Petal.png'),
  'Rose':           require('../../assets/images/PLANTS/Rose.png'),
  'Starvine':       require('../../assets/images/PLANTS/Starvine.png'),
  'Strawberry':     require('../../assets/images/PLANTS/Strawberry.png'),
  'Sunpetal':       require('../../assets/images/PLANTS/Sunpetal.png'),
  'Tomato':         require('../../assets/images/PLANTS/Tomato.png'),
  'Wheat':          require('../../assets/images/PLANTS/Wheat.png'),
};

const STORAGE_KEY = '@garden_training_data_v2';
const GEMINI_KEY = 'AIzaSyBvXPPViytOAsUQJwLNu3GNLzhKKP0zPS4';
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
type SupabaseCrop = {
  id: number; name: string; emoji: string; rarity: string; rarity_tier: number;
  base_price: number; base_weight: number; sell_lush: number;
  buy_price: number | null; grow_time: string | null; lush_time: string | null;
  harvest_type: string | null; fruit_regrow: string | null; giant_chance: number;
  strategy: string | null; tba: boolean;
};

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
  {name:'Mango',        basePrice:10000, baseWeight:0.25, emoji:'🥭', rarity:'Legendary', rarityTier:5, tba:false},
  {name:'Emberwood',    basePrice:2200,  baseWeight:0.15, emoji:'🔥', rarity:'Epic',      rarityTier:4, tba:false},
  {name:'Orange',       basePrice:1800,  baseWeight:0.21, emoji:'🍊', rarity:'Epic',      rarityTier:4, tba:false},
  {name:'Pomegranate',  basePrice:0,     baseWeight:0.28, emoji:'🍇', rarity:'Epic',      rarityTier:4, tba:true },
  {name:'Cabbage',      basePrice:60000, baseWeight:1.10, emoji:'🥬', rarity:'Legendary', rarityTier:5, tba:false},
  {name:'Bamboo',       basePrice:70000, baseWeight:0.12, emoji:'🎋', rarity:'Legendary', rarityTier:5, tba:false},
  {name:'Cherry',       basePrice:8000,  baseWeight:0.01, emoji:'🍒', rarity:'Legendary', rarityTier:5, tba:false},
  {name:'Dawn Blossom', basePrice:12000, baseWeight:0.12, emoji:'🌸', rarity:'Legendary', rarityTier:5, tba:false},
  {name:'Dawn Fruit',   basePrice:600,   baseWeight:0.06, emoji:'🍑', rarity:'Legendary', rarityTier:5, tba:false},
  {name:'Olive',        basePrice:0,     baseWeight:0.06, emoji:'🫒', rarity:'Legendary', rarityTier:5, tba:true },
];

// ─── PLANT IMAGES ─────────────────────────────────────────────────────────────
const PLANT_IMG: Record<string, any> = {
  'Carrot':       require('../../assets/images/PLANTS/Carrot.png'),
  'Corn':         require('../../assets/images/PLANTS/Corn.png'),
  'Sunpetal':     require('../../assets/images/PLANTS/Sunpetal.png'),
  'Dandelion':    require('../../assets/images/PLANTS/Dandelion.png'),
  'Onion':        require('../../assets/images/PLANTS/Onion.png'),
  'Mushroom':     require('../../assets/images/PLANTS/Mushroom.png'),
  'Strawberry':   require('../../assets/images/PLANTS/Strawberry.png'),
  'Goldenberry':  require('../../assets/images/PLANTS/Goldenberry.png'),
  'Bell Pepper':  require('../../assets/images/PLANTS/Bell Pepper.png'),
  'Beetroot':     require('../../assets/images/PLANTS/Beetroot.png'),
  'Tomato':       require('../../assets/images/PLANTS/Tomato.png'),
  'Rose':         require('../../assets/images/PLANTS/Rose.png'),
  'Apple':        require('../../assets/images/PLANTS/Apple.png'),
  'Amberpine':    require('../../assets/images/PLANTS/Emberpine.png'),
  'Birch':        require('../../assets/images/PLANTS/Birch.png'),
  'Wheat':        require('../../assets/images/PLANTS/Wheat.png'),
  'Banana':       require('../../assets/images/PLANTS/Banana.png'),
  'Potato':       require('../../assets/images/PLANTS/Potato.png'),
  'Plum':         require('../../assets/images/PLANTS/Plum.png'),
  'Emberwood':    require('../../assets/images/PLANTS/emberwood.png'),
  'Orange':       require('../../assets/images/PLANTS/Orange.png'),
  'Cabbage':      require('../../assets/images/PLANTS/cabbage.png'),
  'Cherry':       require('../../assets/images/PLANTS/cherry.png'),
  'Dawn Blossom': require('../../assets/images/PLANTS/Dawn Blossom.png'),
  'Dawn Fruit':   require('../../assets/images/PLANTS/Dawn Fruit.png'),
  'Olive':        require('../../assets/images/PLANTS/Olive.png'),
};

// ─── CROP PROFILES ─────────────────────────────────────────────────────────────────
type CropProfile = {
  buyPrice: number | null;
  sellLush: number;
  growTime: string;
  lushTime: string;
  harvestType: 'single' | 'multi';
  fruitRegrow: string | null;
  giantChance: number;
  strategy: string;
};
export const CROP_PROFILES: Record<string, CropProfile> = {
  'Cabbage':{
    buyPrice:150000, sellLush:180000, growTime:'2h 10m', lushTime:'15h 36m',
    harvestType:'single', fruitRegrow:null, giantChance:0.01,
    strategy:'Single-harvest — most expensive standard crop at 150k seed. 1.1 kg base weight (heaviest crop). Only plant during Starfall or Thunderstorm. Favorite immediately. Best combos: Starstruck (6.5×) or Meteoric (10×) at Lush for up to 3.6M Shillings.'},
  'Cherry':{
    buyPrice:1000000, sellLush:24000, growTime:'2h 30m', lushTime:'18h',
    harvestType:'multi', fruitRegrow:'30m', giantChance:0.01,
    strategy:'Most expensive seed in game at 1M Shillings. Multi-harvest — fruit regrows every 30 min. Only harvest at Lush. Stack sprinklers + Harvesting Bell for enormous cherries. Requires ~18h online to reach Lush. Comes in 3 visual variants: Pink, Green, White.'},
  'Dawn Blossom':{
    buyPrice:null, sellLush:33000, growTime:'2h 13m', lushTime:'15h 60m',
    harvestType:'multi', fruitRegrow:'26m 40s', giantChance:0.01,
    strategy:'Exclusive from Premium Dawn Seed Pack (1.5% drop rate). ~6 blossoms per harvest. Favorite immediately and stay online. Stack sprinklers to boost weight from 0.12 kg to 0.3–0.5 kg for far higher returns via quadratic scaling. ~18h to reach Lush.'},
  'Dawn Fruit':{
    buyPrice:null, sellLush:1800, growTime:'11m', lushTime:'1h 19m',
    harvestType:'multi', fruitRegrow:'2m 30s', giantChance:0.01,
    strategy:'Exclusive from Premium Dawn Seed Pack. Fastest legendary crop (11 min). Base price tiny (600 $) but sprinkler-boosted fruit sells for 25–70× more via quadratic weight scaling. Stack Basic + Turbo + Super sprinklers for 0.3–0.5 kg harvests.'},
  'Olive':{
    buyPrice:null, sellLush:27000, growTime:'3h', lushTime:'21h 36m',
    harvestType:'multi', fruitRegrow:'36m', giantChance:0.01,
    strategy:'Exclusive from Premium Gardener Seed Pack (1.5% drop rate). 20 fruits per harvest — up to 540k Shillings per cycle at Lush. Longest grow time of legendaries (~21h online). Compare to Dawn Blossom: Olive earns more per cycle but Dawn Blossom grows faster.'},
  'Wheat':{
    buyPrice:12000, sellLush:21600, growTime:'12m 30s', lushTime:'1h 30m',
    harvestType:'single', fruitRegrow:null, giantChance:0.01,
    strategy:'Best mass-planting crop — buy from Bill for 12k. Stack sprinklers (Basic + Turbo + Super) + Grow All for instant massive harvests. Community-tested: full harvest cleared $43M. Single-harvest — rebuy seed each time. Excellent ROI for active farmers.'},
  'Banana':{
    buyPrice:30000, sellLush:2250, growTime:'25m', lushTime:'3h',
    harvestType:'multi', fruitRegrow:'5m', giantChance:0.01,
    strategy:'Buy from Bill for 30k. Multi-harvest — regrows every 5 min after picking. Strong mid-to-late game crop. Stack sprinklers for quadratic weight boost. Plant during Starfall or Thunderstorm for best mutation bonuses.'},
  'Potato':{
    buyPrice:100000, sellLush:4500, growTime:'41m 40s', lushTime:'5h',
    harvestType:'multi', fruitRegrow:'8m 20s', giantChance:0.01,
    strategy:'Best crop for Variant Farming ("Potato Method"): plant with stacked sprinklers, harvest all fruit, use Shovel to delete non-Silver/Gold fruit. Potatoes regrow instantly — fill garden with Silver/Gold variants in ~10 min. Community-tested: 11.5M+ Shillings.'},
  'Plum':{
    buyPrice:60000, sellLush:3000, growTime:'33m 20s', lushTime:'3h 60m',
    harvestType:'multi', fruitRegrow:'6m 40s', giantChance:0.01,
    strategy:'Buy from Bill for 60k. Multi-harvest — fruit regrows every 6m 40s. At Lush + Gold variant returns are extraordinary. Use stacked sprinklers + Harvesting Bell to clear all fruit then let them regrow heavier each cycle.'},
  'Bamboo':{
    buyPrice:175000, sellLush:210000, growTime:'1h', lushTime:'7h 12m',
    harvestType:'single', fruitRegrow:null, giantChance:0.01,
    strategy:'Buy from Bill for 175k Shillings or 399 Robux. Bamboo Lush time is about 8 hours online — plan for extended sessions. Has an invisible climbable truss structure — plant next to tall fruit trees (Cherry, Plum, Dawn Blossom, Olive) for easy access. Single-harvest with $70,000 base value — at Lush that\'s $210,000 per harvest. Game-changer for mobile players who struggle to reach tree fruits.'},
  'Mango':{
    buyPrice:10000000, sellLush:30000, growTime:'5h 20m', lushTime:'38h 24m',
    harvestType:'multi', fruitRegrow:null, giantChance:0.01,
    strategy:'Buy from Bill for 10M Shillings or 849 Robux — the most expensive seed in Garden Horizons. Multi-harvest means it regrows after picking, so the massive seed cost pays back over multiple cycles. At Lush that\'s $30,000 per harvest before mutations. Stack sprinklers to maximize fruit weight and value.'},
  'Emberwood':{
    buyPrice:null, sellLush:6600, growTime:'36m 40s', lushTime:'4h 24m',
    harvestType:'multi', fruitRegrow:'7m 20s', giantChance:0.01,
    strategy:'Exclusive from Premium Dawn Seed Pack (5.5% Epic drop rate). Multi-harvest — fruit regrows every 7m 20s. Base sell price 2,200 (6,600 at Lush). Stack sprinklers for weight boost — at 0.15 kg base weight quadratic scaling adds significant value to heavier specimens. Every cycle after the first is pure profit.'},
  'Orange':{
    buyPrice:null, sellLush:5400, growTime:'30m', lushTime:'3h 36m',
    harvestType:'multi', fruitRegrow:'6m', giantChance:0.01,
    strategy:'Exclusive from Premium Gardener Seed Pack (5.5% Epic drop rate). Heaviest seed-pack plant at 0.21 kg base weight — heavier fruits yield significantly more due to quadratic scaling. Multi-harvest with fruit regrowing every 6 minutes. A 0.30 kg Sandy Lush orange can fetch over 22,000 Shillings.'},
};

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
type JSection = 'menu'|'crops'|'mutations'|'gears';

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
  { emoji:'�', name:'Bamboo',       note:'Legendary · Base 70,000' },
  { emoji:'🌾', name:'Wheat',        note:'Epic · Base 7,200' },
  { emoji:'🥔', name:'Potato',       note:'Epic · Base 1,500' },
  { emoji:'🔥', name:'Emberwood',    note:'Epic · Base 2,200' },
  { emoji:'🍊', name:'Orange',       note:'Epic · Base 1,800' },
  { emoji:'🥭', name:'Mango',        note:'Legendary · Base 10,000' },
  { emoji:'🍒', name:'Cherry',       note:'Legendary · Base 8,000' },
  { emoji:'🥬', name:'Cabbage',      note:'Legendary · Base 60,000' },
  { emoji:'🌸', name:'Dawn Blossom', note:'Legendary · Base 12,000' },
];

// ─── GEARS ───────────────────────────────────────────────────────────────────
const GEARS_STATIC = [
  {name:'Watering Can',    emoji:'🪣', description:'Waters a 3×3 area around the tile.', category:'Basic'},
  {name:'Trowel',         emoji:'🛠️', description:'Plants seeds into a single soil tile.', category:'Basic'},
  {name:'Hoe',            emoji:'⚒️', description:'Tills soil in a 1×3 row for planting.', category:'Basic'},
  {name:'Rake',           emoji:'🌾', description:'Clears weeds and debris from a plot.', category:'Basic'},
  {name:'Shovel',         emoji:'⛏️', description:'Removes placed objects and crops.', category:'Basic'},
  {name:'Sprinkler',      emoji:'💧', description:'Auto-waters a 5×5 area every in-game cycle.', category:'Advanced'},
  {name:'Harvesting Bell',emoji:'🔔', description:'Instantly harvests all ripe crops on the plot.', category:'Advanced'},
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

// Returns seconds until the next 5-minute clock boundary (:00 :05 :10 ... :55)
// e.g. at 3:03:00 → 120s (next boundary is 3:05), at 3:00:00 → 300s
function secsToNextFiveMins(): number {
  const now = new Date();
  const elapsed = now.getMinutes() * 60 + now.getSeconds();
  const next = Math.ceil((elapsed + 1) / 300) * 300;
  return Math.min(next - elapsed, 300);
}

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
  const [jSection, setJSection]  = useState<JSection>('menu');
  // admin
  const [adminTaps, setAdminTaps]          = useState(0);
  const [adminLastTap, setAdminLastTap]    = useState(0);
  const [adminLoginOpen, setAdminLoginOpen]= useState(false);
  const [adminAuthed, setAdminAuthed]      = useState(false);
  const [adminPanelOpen, setAdminPanelOpen]= useState(false);
  const [adminLoginUser, setAdminLoginUser]= useState('');
  const [adminLoginPass, setAdminLoginPass]= useState('');
  const [adminLoginErr, setAdminLoginErr]  = useState('');
  const [adminLoginLoading, setAdminLoginLoading] = useState(false);
  const [adminTab, setAdminTab]            = useState<'plants'|'gears'|'mldata'>('plants');
  const [adminSection, setAdminSection]    = useState<'list'|'addCrop'|'addGear'>('list');
  const [adminCropForm, setAdminCropForm]  = useState({name:'',emoji:'',rarity:'Common',basePrice:'',baseWeight:'',tba:false,buyPrice:'',growTime:'',lushTime:'',harvestType:'single',strategy:''});
  const [adminGearForm, setAdminGearForm]  = useState({name:'',emoji:'',description:'',category:'Basic'});
  const [adminEditCrop, setAdminEditCrop]  = useState<any>(null);
  const [adminEditGear, setAdminEditGear]  = useState<any>(null);
  const [adminDeleteMode, setAdminDeleteMode]       = useState(false);
  const [adminDeleteSelected, setAdminDeleteSelected] = useState<string[]>([]);
  const [adminConfirmDelete, setAdminConfirmDelete] = useState(false);
  const [supabaseGears, setSupabaseGears]  = useState<any[]>([]);
  const [pressedCrop, setPressedCrop] = useState<string|null>(null);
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
  const [tData, setTData]         = useState<TrainingEntry[]>(DEFAULT_TRAINING);
  const [myData, setMyData]       = useState<TrainingEntry[]>([]);
  const [dataLoaded, setDataLoaded] = useState(false);
  const [aiOpen, setAiOpen]     = useState(false);
  const [editE, setEditE]       = useState<TrainingEntry|null>(null);
  const [addMode, setAddMode]   = useState(false);
  const [newE, setNewE]         = useState<TrainingEntry|null>(null);
  const [detailE, setDetailE]   = useState<TrainingEntry|null>(null);
  const [detailEditMode, setDetailEditMode] = useState(false);
  const [detailEditVals, setDetailEditVals] = useState({actualPrice:'', actualWeight:'', mutationSum:'', variantMult:''});
  const [chatMsgs, setChatMsgs] = useState<ChatMsg[]>([{role:'model', text:'Hi! I\'m your Garden Horizons assistant 🌱 Ask me anything about crops, mutations, prices, or farming strategies!'}]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [ytFullscreen, setYtFullscreen] = useState(false);
  const [stockLoading, setStockLoading] = useState(true);
  const [stockPlants, setStockPlants] = useState<string[]>([]);
  const [stockGears, setStockGears] = useState<string[]>([]);
  const [stockConnected, setStockConnected] = useState(false);
  const [lastStockUpdate, setLastStockUpdate] = useState<Date|null>(null);
  const [stockTimerSecs, setStockTimerSecs] = useState(300);
  const [notifyModalOpen, setNotifyModalOpen] = useState(false);
  const [watchedPlants, setWatchedPlants] = useState<string[]>([]);
  const [watchedGears, setWatchedGears] = useState<string[]>([]);
  const [notifyDraft, setNotifyDraft] = useState<{plants:string[],gears:string[]}>({plants:[],gears:[]});
  const chatScrollRef = useRef<ScrollView>(null);
  const stockWebViewRef = useRef<WebView>(null);

  const sendChat = useCallback((history: ChatMsg[]) => {
    setChatLoading(true);
    fetch(GEMINI_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: GH_SYSTEM_PROMPT }] },
        contents: history.map(m => ({ role: m.role, parts: [{ text: m.text }] })),
      }),
    })
      .then(r => r.json())
      .then(j => {
        if (j?.error) {
          setChatMsgs(p => [...p, { role: 'model', text: `API error: ${j.error.message}` }]);
          return;
        }
        const reply = j?.candidates?.[0]?.content?.parts?.[0]?.text;
        setChatMsgs(p => [...p, { role: 'model', text: reply ?? 'No response returned. Please try again.' }]);
      })
      .catch(err => {
        setChatMsgs(p => [...p, { role: 'model', text: `Connection error: ${err?.message ?? 'unknown'}. Check your internet.` }]);
      })
      .finally(() => setChatLoading(false));
  }, []);
  const slideAnim              = useRef(new Animated.Value(0)).current;
  const addSlideAnim           = useRef(new Animated.Value(0)).current;
  const detailSlideAnim        = useRef(new Animated.Value(0)).current;
  const aiBackdropAnim         = useRef(new Animated.Value(0)).current;
  const addBackdropAnim        = useRef(new Animated.Value(0)).current;
  const detailBackdropAnim     = useRef(new Animated.Value(0)).current;
  const navAnim                = useRef(new Animated.Value(0)).current;
  const cropProfileSlideAnim   = useRef(new Animated.Value(0)).current;
  const cropProfileBackdropAnim= useRef(new Animated.Value(0)).current;
  const adminTabAnim           = useRef(new Animated.Value(0)).current;

  const [cropProfileOpen, setCropProfileOpen] = useState(false);
  const [selCropName, setSelCropName]         = useState<string|null>(null);
  const [supabaseCrops, setSupabaseCrops]     = useState<SupabaseCrop[]>([]);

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

  // Load myData from AsyncStorage (local — shown in journal)
  useEffect(() => {
    (async () => {
      try {
        const saved = await AsyncStorage.getItem(STORAGE_KEY);
        if (saved) {
          const parsed: TrainingEntry[] = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            // de-duplicate entries that share the same id (can happen from rapid saves)
            const seen = new Set<string>();
            const deduped = parsed.filter((e: TrainingEntry) => { if (seen.has(e.id)) { e.id = `${Date.now()}-${Math.random().toString(36).slice(2,7)}`; } seen.add(e.id); return true; });
            setMyData(deduped);
          }
        }
      } catch {}
      setDataLoaded(true);
    })();
  }, []);

  // Load tData from Supabase cloud (used by ML model — all users' data)
  useEffect(() => {
    (async () => {
      try {
        const { data, error } = await supabase
          .from('GH Data')
          .select('*')
          .order('created_at', { ascending: true });
        if (!error && data) {
          if (data.length > 0) {
            setTData(data.map(rowToEntry));
          } else {
            // Table is empty — seed it with the 26 default training entries
            // Strip local string ids; Supabase auto-assigns int8 ids
            const rows = DEFAULT_TRAINING.map(e => {
              const { id: _omit, ...row } = entryToRow(e);
              return row;
            });
            const { data: inserted, error: seedErr } = await supabase
              .from('GH Data')
              .insert(rows)
              .select();
            if (!seedErr && inserted) {
              setTData(inserted.map(rowToEntry));
            } else {
              console.warn('[GH Data seed error]', seedErr?.message);
              setTData(DEFAULT_TRAINING);
            }
          }
        }
      } catch {}
    })();
  }, []);

  // auto-save myData to AsyncStorage whenever it changes (skip initial load)
  useEffect(() => {
    if (!dataLoaded) return;
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(myData)).catch(() => {});
  }, [myData, dataLoaded]);

  // Sync CROPS → Supabase (upsert so rarity/price changes are always pushed)
  useEffect(() => {
    (async () => {
      try {
        const rows = CROPS.map(c => ({
          name: c.name, emoji: c.emoji, rarity: c.rarity, rarity_tier: c.rarityTier,
          base_price: c.basePrice, base_weight: c.baseWeight,
          sell_lush: c.basePrice * 3,
          buy_price:    CROP_PROFILES[c.name]?.buyPrice    ?? null,
          grow_time:    CROP_PROFILES[c.name]?.growTime    ?? null,
          lush_time:    CROP_PROFILES[c.name]?.lushTime    ?? null,
          harvest_type: CROP_PROFILES[c.name]?.harvestType ?? null,
          fruit_regrow: CROP_PROFILES[c.name]?.fruitRegrow ?? null,
          giant_chance: CROP_PROFILES[c.name]?.giantChance ?? 0.01,
          strategy:     CROP_PROFILES[c.name]?.strategy    ?? null,
          tba: c.tba,
        }));

        // Upsert: insert or update on name conflict — keeps Supabase in sync with local CROPS
        await supabase.from('Crops').upsert(rows, { onConflict: 'name' });

        // Fetch the now-synced list
        const { data: synced } = await supabase
          .from('Crops')
          .select('*')
          .order('rarity_tier', { ascending: true });
        if (synced) setSupabaseCrops(synced);
      } catch {}
    })();
  }, []);

  // Fetch admin-added gears from Supabase
  useEffect(() => {
    (async () => {
      try {
        const { data } = await supabase.from('Gears').select('*');
        if (data) setSupabaseGears(data);
      } catch {}
    })();
  }, []);

  // Update selected crop to use Supabase data once loaded
  useEffect(() => {
    if (supabaseCrops.length > 0 && crop.name) {
      const sbCrop = supabaseCrops.find(c => c.name === crop.name);
      if (sbCrop) {
        setCrop({
          name: sbCrop.name,
          basePrice: sbCrop.base_price,
          baseWeight: sbCrop.base_weight,
          emoji: sbCrop.emoji,
          rarity: sbCrop.rarity,
          rarityTier: sbCrop.rarity_tier,
          tba: sbCrop.tba,
        });
      }
    }
  }, [supabaseCrops]);

  // Handle WebView messages (scraped stock data)
  const handleStockWebViewMessage = useCallback((event: any) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      console.log('📦 Received stock data from WebView scraper');
      
      if (data.error) {
        console.log('❌ Scraper reported error:', data.error);
        setStockConnected(false);
        return;
      }
      
      if (data.plants || data.gears) {
        console.log('📦 Stock data update:');
        console.log(`   Previous: ${stockPlants.length} plants, ${stockGears.length} gears`);
        console.log(`   New: ${data.plants?.length || 0} plants, ${data.gears?.length || 0} gears`);
        console.log(`   Plants: ${data.plants?.join(', ')}`);
        console.log(`   Gears: ${data.gears?.join(', ')}`);
        
        setStockPlants(data.plants || []);
        setStockGears(data.gears || []);
        setLastStockUpdate(new Date());
        setStockConnected(true);
        setStockLoading(false);
        setStockTimerSecs(300); // reset timer on successful data
        console.log('🔄 Stock updated at', new Date().toLocaleTimeString());
      } else {
        setStockLoading(false);
      }
    } catch (err) {
      console.log('❌ Error parsing WebView message:', err);
      setStockConnected(false);
      setStockLoading(false);
    }
  }, [stockPlants.length, stockGears.length]);

  // Refresh stock data by reloading WebView
  const refreshStockData = useCallback(() => {
    console.log('🔄 Refreshing stock data...');
    if (stockWebViewRef.current) {
      stockWebViewRef.current.reload();
    }
  }, []);

  // Pull-to-refresh
  const [refreshing, setRefreshing] = useState(false);
  const onPullRefresh = useCallback(async () => {
    setRefreshing(true);
    // Clear & reload stock data
    refreshStockData();
    // Re-fetch crops from Supabase
    try {
      const { data: freshCrops } = await supabase
        .from('Crops').select('*').order('rarity_tier', { ascending: true });
      if (freshCrops) setSupabaseCrops(freshCrops);
    } catch {}
    // Wait for stock data to come back (up to 6s), then dismiss spinner
    await new Promise<void>(resolve => {
      let elapsed = 0;
      const check = setInterval(() => {
        elapsed += 300;
        // stockLoading will be set false by handleStockWebViewMessage
        if (elapsed >= 6000) { clearInterval(check); resolve(); }
        else if (elapsed >= 1200) { clearInterval(check); resolve(); } // min 1.2s
      }, 300);
    });
    setRefreshing(false);
  }, [refreshStockData]);

  // 1-second countdown synced to real clock 5-min boundaries (:00 :05 :10 ... :55)
  // Tick-only: pure state decrement, no side effects inside updater
  useEffect(() => {
    setStockTimerSecs(secsToNextFiveMins()); // sync to clock on mount
    const tick = setInterval(() => {
      setStockTimerSecs(prev => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(tick);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Separately watch for 0 and fire the refresh
  useEffect(() => {
    if (stockTimerSecs === 0) {
      console.log('⏰ 5-min boundary reached — refreshing stock...');
      refreshStockData();
      setStockTimerSecs(secsToNextFiveMins()); // re-sync to next boundary
    }
  }, [stockTimerSecs, refreshStockData]);

  // JavaScript to inject into WebView for DOM scraping
  const stockScraperJS = `
    (function() {
      try {
        console.log('🔍 Starting DOM scrape of gardenhorizonswiki.com/stock/');
        
        // Extract plants - look for links with /plants/ in href
        const plantLinks = document.querySelectorAll('a[href*="/plants/"]');
        const plants = [];
        plantLinks.forEach(link => {
          // Get the URL path to extract plant name
          const href = link.getAttribute('href');
          if (href) {
            const match = href.match(/\\/plants\\/([^\\/]+)/);
            if (match && match[1]) {
              // Capitalize first letter
              const name = match[1].charAt(0).toUpperCase() + match[1].slice(1);
              plants.push(name);
            }
          }
        });
        
        // Extract gears - look for links with /gear/ in href
        const gearLinks = document.querySelectorAll('a[href*="/gear/"]');
        const gears = [];
        gearLinks.forEach(link => {
          // Get the URL path to extract gear name
          const href = link.getAttribute('href');
          if (href) {
            const match = href.match(/\\/gear\\/([^\\/]+)/);
            if (match && match[1]) {
              // Replace hyphens with spaces and capitalize
              const name = match[1].split('-').map(word => 
                word.charAt(0).toUpperCase() + word.slice(1)
              ).join(' ');
              gears.push(name);
            }
          }
        });
        
        console.log('✅ Scraping complete:');
        console.log('   Plants found:', plants.length, plants);
        console.log('   Gears found:', gears.length, gears);
        
        // Send data back to React Native
        window.ReactNativeWebView.postMessage(JSON.stringify({
          plants: [...new Set(plants)], // Remove duplicates
          gears: [...new Set(gears)],
          timestamp: new Date().toISOString()
        }));
      } catch (error) {
        console.error('❌ Scraping error:', error);
        window.ReactNativeWebView.postMessage(JSON.stringify({
          error: error.message,
          plants: [],
          gears: [],
          timestamp: new Date().toISOString()
        }));
      }
    })();
  `;

  // export myData to PDF and share
  const exportCSV = useCallback(async () => {
    const rows = myData.map(d => `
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
<p>Exported ${new Date().toLocaleDateString()} &bull; ${myData.length} data point${myData.length!==1?'s':''} &bull; Model accuracy: ${acc.includes('%')?acc.split('·')[0].trim():'calculating...'}</p>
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
  }, [myData, acc]);

  // Train model — Supabase cloud data preferred; falls back to local myData
  useEffect(() => {
    const modelData = tData.length > 0 ? tData : myData;
    const timer = setTimeout(() => {
      const w = trainModel(modelData);
      setMW(w);
      if (modelData.length) {
        const errs = modelData.map(d => {
          const p = predict(w, d.basePrice, d.baseWeight, d.actualWeight, d.rarityTier, d.mutationSum, d.variantMult);
          return Math.abs(p - d.actualPrice) / d.actualPrice * 100;
        });
        setAcc(`~${(100 - errs.reduce((a,b)=>a+b,0)/errs.length).toFixed(1)}% avg · ${modelData.length} data points`);
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [tData, myData]);

  const openAI = () => {
    setAiOpen(true);
    Animated.parallel([
      Animated.spring(slideAnim,      {toValue:1, useNativeDriver:true, tension:72, friction:13}),
      Animated.timing(aiBackdropAnim, {toValue:1, duration:260, useNativeDriver:true}),
    ]).start();
  };
  const closeAI = () => {
    Animated.parallel([
      Animated.timing(slideAnim,      {toValue:0, duration:240, useNativeDriver:true}),
      Animated.timing(aiBackdropAnim, {toValue:0, duration:200, useNativeDriver:true}),
    ]).start(() => { setAiOpen(false); setEditE(null); });
  };
  const openAdd = () => {
    setNewE(buildEntry());
    setAddMode(true);
    Animated.parallel([
      Animated.spring(addSlideAnim,      {toValue:1, useNativeDriver:true, tension:72, friction:13}),
      Animated.timing(addBackdropAnim,   {toValue:1, duration:260, useNativeDriver:true}),
    ]).start();
  };
  const closeAdd = () => {
    Animated.parallel([
      Animated.timing(addSlideAnim,    {toValue:0, duration:240, useNativeDriver:true}),
      Animated.timing(addBackdropAnim, {toValue:0, duration:200, useNativeDriver:true}),
    ]).start(() => { setAddMode(false); setNewE(null); });
  };
  const openDetail = (entry: TrainingEntry) => {
    setDetailE(entry);
    Animated.parallel([
      Animated.spring(detailSlideAnim,      {toValue:1, useNativeDriver:true, tension:72, friction:13}),
      Animated.timing(detailBackdropAnim,   {toValue:1, duration:260, useNativeDriver:true}),
    ]).start();
  };
  const closeDetail = () => {
    setDetailEditMode(false);
    Animated.parallel([
      Animated.timing(detailSlideAnim,    {toValue:0, duration:240, useNativeDriver:true}),
      Animated.timing(detailBackdropAnim, {toValue:0, duration:200, useNativeDriver:true}),
    ]).start(() => setDetailE(null));
  };

  const openCropProfile = (name: string) => {
    setSelCropName(name);
    setCropProfileOpen(true);
    Animated.parallel([
      Animated.spring(cropProfileSlideAnim,      {toValue:1, useNativeDriver:true, tension:72, friction:13}),
      Animated.timing(cropProfileBackdropAnim,   {toValue:1, duration:260, useNativeDriver:true}),
    ]).start();
  };
  const closeCropProfile = () => {
    Animated.parallel([
      Animated.timing(cropProfileSlideAnim,    {toValue:0, duration:240, useNativeDriver:true}),
      Animated.timing(cropProfileBackdropAnim, {toValue:0, duration:200, useNativeDriver:true}),
    ]).start(() => { setCropProfileOpen(false); setSelCropName(null); });
  };

  // nav to a tab index (0=home, 1=calc, 2=journal) with spring animation
  const navTo = (idx: number, tab: BTab) => {
    setBTab(tab);
    if (tab === 'journal') setJSection('menu');
    Animated.spring(navAnim, {toValue:idx, useNativeDriver:true, tension:80, friction:12}).start();
  };

  const buildEntry = (): TrainingEntry => {
    const w    = parseFloat(wStr) || 0;
    const ms   = muts.reduce((a,m) => a + m.value, 0);
    const vm   = colorV.mult && colorV.value ? lush * colorV.value : lush;
    const est  = mW ? predict(mW, crop.basePrice, crop.baseWeight, w, crop.rarityTier, ms, vm) : 0;
    return {
      id:            `${Date.now()}-${Math.random().toString(36).slice(2,7)}`,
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
    const cropList = supabaseCrops.length > 0 ? supabaseCrops : CROPS;
    let list = filter === 'All' ? cropList : cropList.filter(c => c.rarity === filter);
    if (search.trim()) list = list.filter(c => c.name.toLowerCase().includes(search.toLowerCase()));
    return list;
  }, [filter, search, supabaseCrops]);

  const result = useMemo(() => {
    if (colorV.id === 'rainbow' || weight <= 0 || crop.tba || crop.basePrice === 0 || !mW) return null;
    const ms  = muts.reduce((a,m) => a + m.value, 0);
    const vm  = colorV.mult && colorV.value ? lush * colorV.value : lush;
    const est = predict(mW, crop.basePrice, crop.baseWeight, weight, crop.rarityTier, ms, vm);
    return { est: Math.round(est), low: Math.round(est*0.92), high: Math.round(est*1.08), mutTotal: 1+ms, vm: Math.round(vm*100)/100 };
  }, [crop, weight, lush, colorV, muts, mW]);

  // ── render ──────────────────────────────────────────────────────────────────
  // Pre-compute nav circle X positions to avoid arithmetic inside JSX (prevents Babel parse error)
  const NAV_X: [number, number, number] = [SW / 6 - 32, SW / 2 - 32, (SW * 5) / 6 - 32];
  const navX = navAnim.interpolate({ inputRange: [0, 1, 2], outputRange: NAV_X });
  const insets = useSafeAreaInsets();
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
          ) : crop.basePrice === 0 ? (
            <View style={s.ph}><Text style={s.phT}>❓ {crop.name} — Cannot Calculate</Text></View>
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
      {bTab !== 'stocks' && <ScrollView
        style={s.scroll}
        contentContainerStyle={s.scrollC}
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled={true}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onPullRefresh}
            tintColor={G}
            colors={[G]}
          />
        }
      >

        {/* ── HOME / DASHBOARD ── */}
        {bTab==='home' && (
          <View style={{paddingTop:6}}>

            {/* Dashboard header card */}
            <View style={s.dashHdr}>
              <TouchableOpacity
                activeOpacity={1}
                onPress={() => {
                  const now = Date.now();
                  const newTaps = now - adminLastTap < 600 ? adminTaps + 1 : 1;
                  setAdminTaps(newTaps);
                  setAdminLastTap(now);
                  if (newTaps >= 3) {
                    setAdminTaps(0);
                    if (adminAuthed) { setAdminPanelOpen(true); setAdminTab('plants'); setAdminSection('list'); setAdminDeleteMode(false); setAdminDeleteSelected([]); }
                    else { setAdminLoginOpen(true); }
                  }
                }}
                style={s.dashHdrLeft}
              >
                <Text style={s.dashTitle}>Garden Horizon</Text>
                <Text style={s.dashSub}>Live Dashboard</Text>
              </TouchableOpacity>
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
              <View style={{flexDirection:'row', alignItems:'center', justifyContent:'space-between'}}>
                <View style={{flexDirection:'row', alignItems:'center', gap:8, flex:1}}>
                  {/* Circle countdown timer */}
                  <StockTimerCircle secs={stockTimerSecs} />
                  <View>
                    <View style={s.secTitleRow}>
                      <View style={s.secAccent}/>
                      <Text style={s.secTitleT}>LIVE GARDEN STOCKS</Text>
                    </View>
                    <View style={{flexDirection:'row',alignItems:'center',gap:6,marginTop:2}}>
                      <View style={[s.stockTeaserDot,stockConnected&&{backgroundColor:'#4caf50'}]}/>
                      <Text style={[s.secCaption,{marginTop:0}]}>{stockLoading?'Loading...':stockConnected?'Active':'Offline'}</Text>
                      {lastStockUpdate && (
                        <Text style={[s.secCaption,{marginTop:0}]}>· Last: {lastStockUpdate.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</Text>
                      )}
                    </View>
                  </View>
                </View>
                {/* Notification bell */}
                <TouchableOpacity
                  style={[s.bellBtn, (watchedPlants.length + watchedGears.length) > 0 && s.bellBtnActive]}
                  onPress={() => { setNotifyDraft({plants:[...watchedPlants], gears:[...watchedGears]}); setNotifyModalOpen(true); }}
                  activeOpacity={0.75}
                >
                  <Text style={{fontSize:18}}>{(watchedPlants.length + watchedGears.length) > 0 ? '\ud83d\udd14' : '\ud83d\udd15'}</Text>
                  {(watchedPlants.length + watchedGears.length) > 0 && (
                    <View style={s.bellBadge}>
                      <Text style={s.bellBadgeT}>{watchedPlants.length + watchedGears.length}</Text>
                    </View>
                  )}
                </TouchableOpacity>
              </View>
            </View>
            
            {/* Stock boxes */}
            <View style={{flexDirection:'row',gap:10}}>
              {/* Plants box */}
              <TouchableOpacity style={[s.stockBox,{flex:1}]} onPress={() => setBTab('stocks')} activeOpacity={0.85}>
                <View style={s.stockBoxHdr}>
                  <Text style={s.stockBoxIcon}>🌱</Text>
                  <Text style={s.stockBoxTitle}>Plants</Text>
                </View>
                <View style={s.stockBoxBody}>
                  {stockPlants.length > 0 ? (
                    <>
                      <Text style={s.stockBoxCount}>{stockPlants.length}</Text>
                      <Text style={s.stockBoxLabel}>in stock now</Text>
                      <View style={{flexDirection:'row',flexWrap:'wrap',gap:4,marginTop:8}}>
                        {stockPlants.slice(0,6).map((plant,i)=>(
                          <View key={i} style={s.stockChip}>
                            <Text style={s.stockChipT}>{plant}</Text>
                          </View>
                        ))}
                        {stockPlants.length > 6 && (
                          <View style={[s.stockChip,{backgroundColor:'#e8f5e9'}]}>
                            <Text style={s.stockChipT}>+{stockPlants.length - 6}</Text>
                          </View>
                        )}
                      </View>
                    </>
                  ) : (
                    <Text style={s.stockBoxEmpty}>{stockLoading ? 'Loading...' : stockConnected ? 'No plants in stock' : 'Offline'}</Text>
                  )}
                </View>
              </TouchableOpacity>
              
              {/* Gears box */}
              <TouchableOpacity style={[s.stockBox,{flex:1}]} onPress={() => setBTab('stocks')} activeOpacity={0.85}>
                <View style={s.stockBoxHdr}>
                  <Text style={s.stockBoxIcon}>⚙️</Text>
                  <Text style={s.stockBoxTitle}>Gears</Text>
                </View>
                <View style={s.stockBoxBody}>
                  {stockGears.length > 0 ? (
                    <>
                      <Text style={s.stockBoxCount}>{stockGears.length}</Text>
                      <Text style={s.stockBoxLabel}>in stock now</Text>
                      <View style={{flexDirection:'row',flexWrap:'wrap',gap:4,marginTop:8}}>
                        {stockGears.slice(0,6).map((gear,i)=>(
                          <View key={i} style={s.stockChip}>
                            <Text style={s.stockChipT}>{gear}</Text>
                          </View>
                        ))}
                        {stockGears.length > 6 && (
                          <View style={[s.stockChip,{backgroundColor:'#e8f5e9'}]}>
                            <Text style={s.stockChipT}>+{stockGears.length - 6}</Text>
                          </View>
                        )}
                      </View>
                    </>
                  ) : (
                    <Text style={s.stockBoxEmpty}>{stockLoading ? 'Loading...' : stockConnected ? 'No gears in stock' : 'Offline'}</Text>
                  )}
                </View>
              </TouchableOpacity>
            </View>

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
                {/* video zoomed to 60% centered inside 88% container */}
                <View style={{alignItems:'center', justifyContent:'center', backgroundColor:'#000', height: Math.round(SW * 0.78 * 9/16)}}>
                  <WebView
                    source={{ uri: `https://m.youtube.com/watch?v=${ytPlaying}` }}
                    style={[s.ytInlineWv, {backgroundColor:'#000'}]}
                    originWhitelist={['*']}
                    allowsFullscreenVideo={true}
                    allowsInlineMediaPlayback={true}
                    javaScriptEnabled={true}
                    domStorageEnabled={true}
                    mediaPlaybackRequiresUserAction={false}
                    startInLoadingState={true}
                    injectedJavaScript={`
                      (function(){
                        var style=document.createElement('style');
                        style.textContent=[
                          'html,body{background:#000!important;margin:0!important;padding:0!important;overflow:hidden!important;}',
                          '#player-container,#player,ytm-player-overlay-renderer,ytm-app,ytm-browse,ytm-single-column-watch-next-results-renderer{background:#000!important;}',
                          'ytm-top-bar-layout-renderer,ytm-slim-owner-renderer,.watch-below-the-player,.related-items-section,ytm-section-list-renderer,footer,ytm-pivot-bar-renderer{display:none!important;}',
                          '.video-container{background:#000!important;}',
                          'video{background:#000!important;display:block!important;}',
                        ].join('');
                        document.head.appendChild(style);
                      })();
                      true;
                    `}
                    renderLoading={() => (
                      <View style={s.ytInlineLoader}>
                        <ActivityIndicator color={G} size="small" />
                      </View>
                    )}
                  />
                </View>
                <View style={{flexDirection:'row', backgroundColor:'#111'}}>
                  <TouchableOpacity
                    style={{flex:1, paddingVertical:9, alignItems:'center' as any, borderRightWidth:1, borderRightColor:'#333'}}
                    onPress={() => setYtFullscreen(true)}
                    activeOpacity={0.8}
                  >
                    <Text style={{color:'#fff', fontSize:12, fontWeight:'700'}}>⛶  Fullscreen</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={{flex:1, paddingVertical:9, alignItems:'center' as any}}
                    onPress={() => setYtPlaying('')}
                    activeOpacity={0.85}
                  >
                    <Text style={s.ytInlineCloseT}>✕  Close</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* ── Fullscreen video modal ── */}
            <Modal visible={ytFullscreen} transparent={false} animationType="fade" onRequestClose={() => setYtFullscreen(false)} supportedOrientations={['portrait','landscape']}>
              <View style={{flex:1, backgroundColor:'#000'}}>
                <WebView
                  source={{ uri: `https://m.youtube.com/watch?v=${ytPlaying}` }}
                  style={{flex:1, backgroundColor:'#000'}}
                  originWhitelist={['*']}
                  allowsFullscreenVideo={true}
                  allowsInlineMediaPlayback={true}
                  javaScriptEnabled={true}
                  domStorageEnabled={true}
                  mediaPlaybackRequiresUserAction={false}
                  startInLoadingState={true}
                  injectedJavaScript={`
                    (function(){
                      var style=document.createElement('style');
                      style.textContent='html,body{background:#000!important;margin:0!important;padding:0!important;}ytm-top-bar-layout-renderer,ytm-pivot-bar-renderer,footer,.watch-below-the-player,ytm-section-list-renderer{display:none!important;}video{background:#000!important;}';
                      document.head.appendChild(style);
                    })();
                    true;
                  `}
                  renderLoading={() => (
                    <View style={{flex:1, backgroundColor:'#000', alignItems:'center', justifyContent:'center'}}>
                      <ActivityIndicator color={G} size="large"/>
                    </View>
                  )}
                />
                <TouchableOpacity
                  style={{position:'absolute', top:44, right:16, backgroundColor:'rgba(0,0,0,0.6)', borderRadius:20, paddingHorizontal:14, paddingVertical:8}}
                  onPress={() => setYtFullscreen(false)}
                  activeOpacity={0.85}
                >
                  <Text style={{color:W, fontSize:13, fontWeight:'800'}}>✕ Exit</Text>
                </TouchableOpacity>
              </View>
            </Modal>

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
                  <Text style={s.journalSub}>Crops · Mutations · Gears</Text>
                </View>

                {/* 2-column grid */}
                <View style={s.jMenuGrid}>
                  {/* Crops */}
                  <TouchableOpacity style={s.jMenuCard} onPress={()=>setJSection('crops')} activeOpacity={0.8}>
                    <View style={[s.jMenuIcon, {backgroundColor:'#e8f5e9'}]}>
                      <Text style={{fontSize:30}}>🥕</Text>
                    </View>
                    <Text style={s.jMenuCardTitle}>Crops</Text>
                    <Text style={s.jMenuCardSub}>{supabaseCrops.length || CROPS.length} crops
· base prices</Text>
                    <View style={[s.jMenuBadge, {backgroundColor:'#e8f5e9'}]}>
                      <Text style={[s.jMenuBadgeT, {color:G}]}>{supabaseCrops.length || CROPS.length} total</Text>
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

                  {/* Gear */}
                  <TouchableOpacity style={s.jMenuCard} onPress={()=>setJSection('gears')} activeOpacity={0.8}>
                    <View style={[s.jMenuIcon, {backgroundColor:'#fce4ec'}]}>
                      <Text style={{fontSize:30}}>⚙️</Text>
                    </View>
                    <Text style={s.jMenuCardTitle}>Gears</Text>
                    <Text style={s.jMenuCardSub}>{GEARS_STATIC.length + supabaseGears.length} tools
· descriptions</Text>
                    <View style={[s.jMenuBadge, {backgroundColor:'#fce4ec'}]}>
                      <Text style={[s.jMenuBadgeT, {color:'#c62828'}]}>{GEARS_STATIC.length + supabaseGears.length} total</Text>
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
                  <Text style={s.journalSub}>{supabaseCrops.length || CROPS.length} crops · base price &amp; rarity reference</Text>
                </View>
                {(['Common','Uncommon','Rare','Epic','Legendary'] as const).map(rar => {
                  const group = (supabaseCrops.length > 0 ? supabaseCrops : CROPS).filter(c=>c.rarity===rar);
                  const col = RAR_C[rar];
                  return (
                    <View key={rar} style={{marginBottom:14}}>
                      <View style={[s.jSectionTag, {backgroundColor:col+'22', borderColor:col+'55'}]}>
                        <View style={[s.jSectionDot, {backgroundColor:col}]}/>
                        <Text style={[s.jSectionTagT, {color:col}]}>{rar}</Text>
                      </View>
                      <View style={s.cropGrid}>
                        {group.map((c: any) => {
                          const name = c.name;
                          const emoji = c.emoji;
                          const basePrice = c.base_price ?? c.basePrice ?? 0;
                          const isTba = c.tba ?? false;
                          return (
                            <TouchableOpacity key={name}
                              style={[s.cropCard, {borderColor:col, borderWidth:1.5}, pressedCrop===name&&{overflow:'hidden' as any}]}
                              onPress={()=>openCropProfile(name)}
                              onLongPress={()=>setPressedCrop(name)}
                              onPressOut={()=>setPressedCrop(null)}
                              activeOpacity={0.85}>
                              {pressedCrop===name && PLANT_IMG[name] && (
                                <Image
                                  source={PLANT_IMG[name]}
                                  style={{position:'absolute',top:0,left:0,right:0,bottom:0,width:'100%',height:'100%',opacity:0.35}}
                                  resizeMode="cover"
                                />
                              )}
                              {isTba && <View style={s.tbaBadge}><Text style={{fontSize:7,color:'#f57f17',fontWeight:'800'}}>TBA</Text></View>}
                              {PLANT_IMG[name]
                                ? <Image source={PLANT_IMG[name]} style={{width:44,height:44}} resizeMode="contain"/>
                                : <Text style={{fontSize:24}}>{emoji}</Text>}
                              <Text style={[s.cName, {color:TD}]}>{name}</Text>
                              <Text style={[s.cRar, {color:col}]}>{c.rarity}</Text>
                              <Text style={{fontSize:9,color:TL,marginTop:2}}>
                                {basePrice>0 ? fmt(basePrice)+' base' : '—'}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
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
            {/* ── GEARS SECTION ── */}
            {jSection==='gears' && (
              <>
                <TouchableOpacity style={s.jBackBtn} onPress={()=>setJSection('menu')} activeOpacity={0.75}>
                  <Text style={s.jBackBtnT}>← Journal</Text>
                </TouchableOpacity>
                <View style={s.journalHdr}>
                  <Text style={s.journalTitle}>⚙️ Gears</Text>
                  <Text style={s.journalSub}>{GEARS_STATIC.length + supabaseGears.length} tools · descriptions &amp; usage</Text>
                </View>
                {['Basic','Advanced'].map(cat => {
                  const items = [
                    ...GEARS_STATIC.filter(g=>g.category===cat),
                    ...supabaseGears.filter((g:any)=>g.category===cat),
                  ];
                  if (!items.length) return null;
                  return (
                    <View key={cat}>
                      <View style={[s.jSectionTag, {backgroundColor:'#fce4ec', borderColor:'#ef9a9a'}]}>
                        <View style={[s.jSectionDot, {backgroundColor:'#e53935'}]}/>
                        <Text style={[s.jSectionTagT, {color:'#c62828'}]}>{cat}</Text>
                      </View>
                      {items.map((gear:any, i:number) => (
                        <View key={i} style={[s.cropCard, {borderColor:'#ef9a9a', borderWidth:1.5, alignItems:'flex-start', padding:12, flexDirection:'row', gap:10}]}>
                          <Text style={{fontSize:28}}>{gear.emoji}</Text>
                          <View style={{flex:1}}>
                            <Text style={s.cName}>{gear.name}</Text>
                            <Text style={{fontSize:11, color:TM, marginTop:3, lineHeight:16}}>{gear.description}</Text>
                          </View>
                          <View style={[s.rarBadge, {backgroundColor:'#fce4ec'}]}>
                            <Text style={[s.rarBadgeT, {color:'#c62828'}]}>{gear.category}</Text>
                          </View>
                        </View>
                      ))}
                    </View>
                  );
                })}
              </>
            )}



            <View style={{height:20}}/>
          </View>
        )}

        {/* ── CALC — CROPS ── */}
        {bTab==='calc' && cTab==='crops' && (
          <View style={s.cropGrid}>
            {filteredCrops.map((c: any) => {
              const rc = RAR_C[c.rarity];
              const cName = c.name;
              const cBasePrice = c.base_price ?? c.basePrice ?? 0;
              const cBaseWeight = c.base_weight ?? c.baseWeight ?? 0;
              const cTba = c.tba ?? false;
              const cEmoji = c.emoji;
              const active = crop.name===cName;
              return (
                <TouchableOpacity key={cName}
                  style={[s.cropCard, active&&{borderColor:rc}, cTba&&cBasePrice===0&&{opacity:0.55}]}
                  onPress={()=>{
                    // Convert to CROPS format when setting state
                    const cropObj = {
                      name: cName,
                      basePrice: cBasePrice,
                      baseWeight: cBaseWeight,
                      emoji: cEmoji,
                      rarity: c.rarity,
                      rarityTier: c.rarity_tier ?? c.rarityTier ?? 1,
                      tba: cTba,
                    };
                    setCrop(cropObj);
                    setWStr(String(cBaseWeight));
                  }}
                  activeOpacity={0.7}>
                  {cTba && <View style={s.tbaBadge}><Text style={{fontSize:7,color:'#f57f17',fontWeight:'800'}}>TBA</Text></View>}
                  {active && <View style={[s.aDot,{backgroundColor:rc}]}/>}
                  {PLANT_IMG[cName]
                    ? <Image source={PLANT_IMG[cName]} style={{width:44,height:44}} resizeMode="contain"/>
                    : <Text style={{fontSize:24}}>{cEmoji}</Text>}
                  <Text style={[s.cName, active&&{color:rc,fontWeight:'800'}]}>{cName}</Text>
                  <Text style={[s.cRar, {color:rc}]}>{c.rarity}</Text>
                  {!cTba && cBasePrice>0 ? (
                    <View style={{flexDirection:'row',alignItems:'center',gap:2,marginTop:3}}>
                      <Text style={{fontSize:9,color:TL}}>{fmt(cBasePrice)}</Text>
                      <Text style={{fontSize:8,color:TL}}>→</Text>
                      <Text style={{fontSize:9,color:G,fontWeight:'700'}}>{fmt(cBasePrice*3)}🌳</Text>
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
              <Text style={{fontSize:13,color:TM,lineHeight:18}}>Mutations <Text style={{fontWeight:'800',color:G}}>freely stack</Text>. Tap any combination — combos 🔗 unlock when ingredients are active.</Text>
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

            {/* ── Individual Mutations ── */}
            <View style={s.mutSectionHdr}>
              <View style={[s.secAccent,{backgroundColor:'#2196f3'}]}/>
              <Text style={[s.secTitleT,{color:'#1565c0'}]}>INDIVIDUAL MUTATIONS</Text>
            </View>
            {MUTATIONS.filter(m=>!m.isCombo).map(mut => {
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
                    <Text style={[s.mutName, isA&&{color:rc}]}>{mut.name}</Text>
                    <Text style={{fontSize:11,fontWeight:'600',marginTop:1,color:rc}}>{mut.rarity} · {mut.trigger}</Text>
                    <Text style={{fontSize:11,color:TL,marginTop:2}} numberOfLines={1}>{mut.desc}</Text>
                  </View>
                  <View style={[s.mutBadge,{backgroundColor:rc+'20',borderColor:rc}]}>
                    <Text style={[s.mutBadgeT,{color:rc}]}>+{mut.value}×</Text>
                  </View>
                </TouchableOpacity>
              );
            })}

            {/* ── Combo Mutations ── */}
            <View style={[s.mutSectionHdr,{marginTop:18}]}>
              <View style={[s.secAccent,{backgroundColor:'#f9a825'}]}/>
              <Text style={[s.secTitleT,{color:'#e65100'}]}>COMBO MUTATIONS</Text>
              <Text style={{fontSize:10,color:TL,marginLeft:4}}>Unlock by activating all ingredients</Text>
            </View>
            {MUTATIONS.filter(m=>m.isCombo).map(mut => {
              const st = getMutState(mut, muts);
              const rc = MUT_C[mut.rarity];
              const isA=st==='active', isR=st==='combo-ready';
              return (
                <TouchableOpacity key={mut.id}
                  style={[s.mutRow, {borderStyle:'dashed'}, isA&&{backgroundColor:rc+'18',borderColor:rc,borderStyle:'solid'}, isR&&{backgroundColor:'#fff9c4',borderColor:'#f9a825',borderStyle:'solid'}]}
                  onPress={()=>toggleMut(mut)} activeOpacity={0.7}>
                  <View style={[s.mutChk, isA&&{backgroundColor:rc,borderColor:rc}, isR&&{backgroundColor:'#f9a825',borderColor:'#f9a825'}]}>
                    {isA && <Text style={{fontSize:13,color:W,fontWeight:'900'}}>✓</Text>}
                    {!isA && isR && <Text style={{fontSize:13,color:W,fontWeight:'900'}}>!</Text>}
                  </View>
                  <Text style={{fontSize:20,flexShrink:0}}>{mut.weather}</Text>
                  <View style={{flex:1}}>
                    <View style={{flexDirection:'row',alignItems:'center',gap:6}}>
                      <Text style={[s.mutName, isA&&{color:rc}]}>{mut.name}</Text>
                      <View style={s.coBadge}><Text style={{fontSize:9,fontWeight:'900',color:'#e65100'}}>🔗 COMBO</Text></View>
                    </View>
                    <Text style={{fontSize:11,fontWeight:'600',marginTop:1,color:rc}}>{mut.rarity} · {mut.trigger}</Text>
                    <Text style={{fontSize:11,color:'#f9a825',fontWeight:'700',marginTop:2}}>Needs: {mut.requires.join(' + ')}</Text>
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

      {/* BOTTOM BAR — pinned to bottom */}
      <View style={[s.bottomBarWrap, {paddingBottom: insets.bottom}]}>
        <View style={s.bottomBar}>
          {/* Sliding circle indicator */}
          <Animated.View style={[s.navCircle, {transform:[{translateX: navX}]}]} pointerEvents="none"/>

          {/* Home */}
          <TouchableOpacity style={s.bItem} onPress={()=>navTo(0,'home')} activeOpacity={0.85}>
            <View style={(bTab==='home'||bTab==='stocks')?s.bIconWrap:s.bIconWrapSm}>
              <Text style={{fontSize:(bTab==='home'||bTab==='stocks')?28:20}}>🏠</Text>
            </View>
            <Text style={[s.bLbl,(bTab==='home'||bTab==='stocks')&&{color:G,fontWeight:'800'}]}>Home</Text>
          </TouchableOpacity>

          {/* Calculator */}
          <TouchableOpacity style={s.bItem} onPress={()=>navTo(1,'calc')} activeOpacity={0.85}>
            <View style={bTab==='calc'?s.bIconWrap:s.bIconWrapSm}>
              <Text style={{fontSize:bTab==='calc'?28:20}}>🌿</Text>
            </View>
            <Text style={[s.bLbl,bTab==='calc'&&{color:G,fontWeight:'800'}]}>Calculator</Text>
          </TouchableOpacity>

          {/* Journal */}
          <TouchableOpacity style={s.bItem} onPress={()=>navTo(2,'journal')} activeOpacity={0.85}>
            <View style={bTab==='journal'?s.bIconWrap:s.bIconWrapSm}>
              <Text style={{fontSize:bTab==='journal'?28:20}}>📔</Text>
            </View>
            <Text style={[s.bLbl,bTab==='journal'&&{color:G,fontWeight:'800'}]}>Journal</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Hidden WebView for stock scraping — rendered off-screen so Android actually builds the DOM */}
      {Platform.OS !== 'web' && (
        <View style={{position:'absolute', left:-9999, top:-9999, width:360, height:640}} pointerEvents="none">
          <WebView
            ref={stockWebViewRef}
            source={{uri: 'https://gardenhorizonswiki.com/stock/'}}
            style={{width:360, height:640, opacity:0}}
            onMessage={handleStockWebViewMessage}
            onLoadEnd={() => {
              // Delay 2s so page JS has time to render dynamic stock content
              setTimeout(() => {
                if (stockWebViewRef.current) {
                  stockWebViewRef.current.injectJavaScript(stockScraperJS);
                }
              }, 2000);
            }}
            onLoadStart={() => { setStockConnected(false); setStockLoading(true); }}
            onError={() => { setStockConnected(false); setStockLoading(false); }}
            javaScriptEnabled={true}
            domStorageEnabled={true}
            originWhitelist={['*']}
            mixedContentMode="always"
          />
        </View>
      )}

      {/* ADMIN LOGIN MODAL */}
      <Modal visible={adminLoginOpen} transparent animationType="fade" onRequestClose={() => { setAdminLoginOpen(false); setAdminLoginErr(''); }}>
        <View style={{flex:1, backgroundColor:'rgba(0,0,0,0.6)', justifyContent:'center', alignItems:'center', padding:24}}>
          <View style={s.adminSheet}>
            <Text style={s.adminTitle}>🔐 Admin Access</Text>
            <Text style={s.adminSub}>Garden Horizon internal panel</Text>
            <TextInput
              style={[s.adminInput, {marginTop:18}]}
              placeholder="Username"
              placeholderTextColor={TL}
              value={adminLoginUser}
              onChangeText={setAdminLoginUser}
              autoCapitalize="none"
            />
            <TextInput
              style={[s.adminInput, {marginTop:10}]}
              placeholder="Password"
              placeholderTextColor={TL}
              value={adminLoginPass}
              onChangeText={setAdminLoginPass}
              secureTextEntry
            />
            {adminLoginErr ? <Text style={{color:WARN, fontSize:12, marginTop:8, fontWeight:'700'}}>{adminLoginErr}</Text> : null}
            <View style={{flexDirection:'row', gap:10, marginTop:18}}>
              <TouchableOpacity style={s.notifyCancel} onPress={() => { setAdminLoginOpen(false); setAdminLoginErr(''); setAdminLoginUser(''); setAdminLoginPass(''); }}>
                <Text style={s.notifyCancelT}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[s.notifyConfirm, adminLoginLoading && {opacity:0.6}]}
                disabled={adminLoginLoading}
                onPress={async () => {
                  if (!adminLoginUser.trim() || !adminLoginPass.trim()) { setAdminLoginErr('Enter username and password.'); return; }
                  setAdminLoginLoading(true); setAdminLoginErr('');
                  try {
                    const { data, error } = await supabase
                      .from('adminacc')
                      .select('id')
                      .eq('username', adminLoginUser.trim())
                      .eq('password', adminLoginPass.trim())
                      .maybeSingle();
                    if (error || !data) { setAdminLoginErr('Invalid credentials.'); }
                    else {
                      setAdminAuthed(true);
                      setAdminLoginOpen(false);
                      setAdminPanelOpen(true);
                      setAdminTab('plants');
                      setAdminSection('list');
                      setAdminDeleteMode(false);
                      setAdminDeleteSelected([]);
                      setAdminLoginUser(''); setAdminLoginPass('');
                    }
                  } catch { setAdminLoginErr('Connection error.'); }
                  setAdminLoginLoading(false);
                }}
              >
                <Text style={s.notifyConfirmT}>{adminLoginLoading ? 'Checking…' : 'Login'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ADMIN PANEL — FULL PAGE */}
      <Modal visible={adminPanelOpen} animationType="slide" onRequestClose={() => { setAdminPanelOpen(false); setAdminDeleteMode(false); setAdminDeleteSelected([]); }}>
        <SafeAreaView style={{flex:1, backgroundColor:'#f4f8f4'}} edges={['top']}>

          {/* ── HEADER ── */}
          <View style={ads.adHdr}>
            <View style={ads.adHdrLeft}>
              {adminSection !== 'list'
                ? <TouchableOpacity style={ads.adBackBtn} onPress={() => { setAdminSection('list'); setAdminDeleteMode(false); setAdminDeleteSelected([]); }}>
                    <Text style={ads.adBackBtnT}>‹ Back</Text>
                  </TouchableOpacity>
                : <View>
                    <Text style={ads.adHdrTitle}>Admin Panel</Text>
                    <Text style={ads.adHdrSub}>Garden Horizons CMS</Text>
                  </View>
              }
            </View>
            <View style={ads.adHdrRight}>
              {adminSection === 'list' && (adminTab === 'plants' || adminTab === 'gears') && !adminDeleteMode && (
                <TouchableOpacity style={ads.adAddBtn} onPress={() => {
                  if (adminTab === 'plants') { setAdminCropForm({name:'',emoji:'',rarity:'Common',basePrice:'',baseWeight:'',tba:false,buyPrice:'',growTime:'',lushTime:'',harvestType:'single',strategy:''}); setAdminSection('addCrop'); }
                  else { setAdminGearForm({name:'',emoji:'',description:'',category:'Basic'}); setAdminSection('addGear'); }
                }}>
                  <Text style={ads.adAddBtnT}>+ Add</Text>
                </TouchableOpacity>
              )}
              {adminSection === 'list' && (adminTab === 'plants' || adminTab === 'gears') && (
                <TouchableOpacity style={[ads.adDelBtn, adminDeleteMode && ads.adDelBtnActive]} onPress={() => { setAdminDeleteMode(d=>!d); setAdminDeleteSelected([]); }}>
                  <Text style={[ads.adDelBtnT, adminDeleteMode && {color:WARN}]}>{adminDeleteMode ? '✕ Cancel' : '⊗ Delete'}</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity style={ads.adCloseBtn} onPress={() => { setAdminPanelOpen(false); setAdminDeleteMode(false); setAdminDeleteSelected([]); }}>
                <Text style={ads.adCloseBtnT}>✕</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* delete-mode banner */}
          {adminDeleteMode && (
            <View style={ads.adDeleteBanner}>
              <Text style={ads.adDeleteBannerT}>{adminDeleteSelected.length === 0 ? 'Tap rows to mark for deletion' : `${adminDeleteSelected.length} item${adminDeleteSelected.length!==1?'s':''} selected`}</Text>
              {adminDeleteSelected.length > 0 && (
                <TouchableOpacity style={ads.adDeleteConfirmBtn} onPress={() => setAdminConfirmDelete(true)}>
                  <Text style={ads.adDeleteConfirmBtnT}>Delete selected</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {/* ── TAB BAR (matches app nav style) ── */}
          {adminSection === 'list' && (
            <View style={ads.adTabBar}>
              {/* ── sliding indicator ── */}
              <Animated.View style={[ads.adTabDot, {
                transform:[{translateX: adminTabAnim.interpolate({
                  inputRange:[0,1,2],
                  outputRange:[SW/6-9, SW/2-9, 5*SW/6-9],
                })}]
              }]}/>
              {([
                {key:'plants', icon:'🌱', label:'Plants'},
                {key:'gears',  icon:'⚙️', label:'Gears'},
                {key:'mldata', icon:'📊', label:'ML Data'},
              ] as const).map(t => {
                const active = adminTab === t.key;
                return (
                  <TouchableOpacity key={t.key} style={ads.adTabItem} activeOpacity={0.75}
                    onPress={() => {
                      const idx = (['plants','gears','mldata'] as const).indexOf(t.key);
                      setAdminTab(t.key);
                      Animated.spring(adminTabAnim, {toValue:idx, useNativeDriver:true, tension:80, friction:11}).start();
                      setAdminDeleteMode(false); setAdminDeleteSelected([]);
                    }}>
                    <View style={[ads.adTabIconWrap, active && ads.adTabIconWrapActive]}>
                      <Text style={{fontSize: active ? 26 : 20}}>{t.icon}</Text>
                    </View>
                    <Text style={[ads.adTabLabel, active && ads.adTabLabelActive]}>{t.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          <ScrollView style={{flex:1}} contentContainerStyle={{padding:16, paddingBottom:48}} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">

            {/* ── PLANTS LIST ── */}
            {adminTab === 'plants' && adminSection === 'list' && (() => {
              const crops = supabaseCrops.length > 0 ? supabaseCrops : CROPS;
              const groups: Record<string, any[]> = {Common:[],Uncommon:[],Rare:[],Epic:[],Legendary:[]};
              crops.forEach((c:any) => { const r = c.rarity ?? 'Common'; (groups[r] = groups[r]||[]).push(c); });
              return (
                <View>
                  {(['Common','Uncommon','Rare','Epic','Legendary'] as const).map(rar => {
                    const list = groups[rar] ?? [];
                    if (!list.length) return null;
                    const col = RAR_C[rar];
                    return (
                      <View key={rar} style={{marginBottom:6}}>
                        <View style={ads.adGroupHeader}>
                          <View style={[ads.adGroupDot, {backgroundColor:col}]}/>
                          <Text style={[ads.adGroupLabel, {color:col}]}>{rar}</Text>
                          <Text style={ads.adGroupCount}>{list.length}</Text>
                        </View>
                        {list.map((c:any) => {
                          const name = c.name;
                          const sel = adminDeleteSelected.includes(name);
                          return (
                            <TouchableOpacity key={name} activeOpacity={0.78}
                              style={[ads.adRow, sel && ads.adRowSelected]}
                              onPress={() => {
                                if (adminDeleteMode) {
                                  setAdminDeleteSelected(prev => prev.includes(name) ? prev.filter(x=>x!==name) : [...prev, name]);
                                } else {
                                  setAdminEditCrop({ name:c.name, emoji:c.emoji, rarity:c.rarity,
                                    basePrice:String(c.base_price??c.basePrice??''), baseWeight:String(c.base_weight??c.baseWeight??''),
                                    tba:c.tba??false, buyPrice:String(c.buy_price??''), growTime:c.grow_time??'',
                                    lushTime:c.lush_time??'', harvestType:c.harvest_type??'single', strategy:c.strategy??'' });
                                }
                              }}>
                              <View style={[ads.adRowEmojiBg, {backgroundColor:col+'18'}]}>
                                {PLANT_IMAGES[name]
                                  ? <Image source={PLANT_IMAGES[name]} style={{width:30, height:30}} resizeMode="contain"/>
                                  : <Text style={{fontSize:22}}>{c.emoji}</Text>
                                }
                              </View>
                              <View style={{flex:1}}>
                                <Text style={[ads.adRowName, sel && {color:WARN}]}>{name}</Text>
                                <View style={{flexDirection:'row', alignItems:'center', gap:6, marginTop:2}}>
                                  <View style={[ads.adRarPill, {backgroundColor:col+'22'}]}>
                                    <Text style={[ads.adRarPillT, {color:col}]}>{rar}</Text>
                                  </View>
                                  {c.tba && <View style={ads.adTbaPill}><Text style={ads.adTbaPillT}>TBA</Text></View>}
                                </View>
                              </View>
                              <View style={{alignItems:'flex-end', gap:3}}>
                                <Text style={ads.adRowPrice}>{(c.base_price??c.basePrice)!=null ? fmt(c.base_price??c.basePrice??0) : '—'}</Text>
                                <Text style={ads.adRowPriceSub}>{(c.base_weight??c.baseWeight)??'—'}kg</Text>
                              </View>
                              {adminDeleteMode
                                ? <View style={[ads.adCheckCircle, sel && ads.adCheckCircleOn]}>{sel && <Text style={{color:W,fontSize:11,fontWeight:'900'}}>✓</Text>}</View>
                                : <Text style={ads.adChevron}>›</Text>
                              }
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    );
                  })}
                </View>
              );
            })()}

            {/* ── GEARS LIST ── */}
            {adminTab === 'gears' && adminSection === 'list' && (() => {
              const allGears = [...GEARS_STATIC, ...supabaseGears];
              const cats: Record<string, any[]> = {};
              allGears.forEach((g:any) => { (cats[g.category]=cats[g.category]||[]).push(g); });
              return (
                <View>
                  {Object.entries(cats).map(([cat, items]) => (
                    <View key={cat} style={{marginBottom:6}}>
                      <View style={ads.adGroupHeader}>
                        <View style={[ads.adGroupDot, {backgroundColor:'#e53935'}]}/>
                        <Text style={[ads.adGroupLabel, {color:'#c62828'}]}>{cat}</Text>
                        <Text style={ads.adGroupCount}>{items.length}</Text>
                      </View>
                      {items.map((g:any) => {
                        const isStatic = GEARS_STATIC.some(sg => sg.name === g.name);
                        const sel = adminDeleteSelected.includes(g.name);
                        return (
                          <TouchableOpacity key={g.name} activeOpacity={0.78}
                            style={[ads.adRow, sel && ads.adRowSelected, isStatic && adminDeleteMode && {opacity:0.45}]}
                            onPress={() => {
                              if (adminDeleteMode) { if (!isStatic) setAdminDeleteSelected(prev=>prev.includes(g.name)?prev.filter(x=>x!==g.name):[...prev,g.name]); }
                              else { setAdminEditGear({name:g.name,emoji:g.emoji,description:g.description,category:g.category}); }
                            }}>
                            <View style={[ads.adRowEmojiBg, {backgroundColor:'#fce4ec'}]}>
                              <Text style={{fontSize:22}}>{g.emoji}</Text>
                            </View>
                            <View style={{flex:1}}>
                              <Text style={[ads.adRowName, sel && {color:WARN}]}>{g.name}</Text>
                              <Text style={ads.adRowDesc} numberOfLines={1}>{g.description}</Text>
                            </View>
                            {isStatic && <View style={ads.adBuiltInBadge}><Text style={ads.adBuiltInBadgeT}>built-in</Text></View>}
                            {adminDeleteMode && !isStatic
                              ? <View style={[ads.adCheckCircle, sel && ads.adCheckCircleOn]}>{sel && <Text style={{color:W,fontSize:11,fontWeight:'900'}}>✓</Text>}</View>
                              : (!adminDeleteMode && <Text style={ads.adChevron}>›</Text>)
                            }
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  ))}
                </View>
              );
            })()}

            {/* ── ML DATA TAB ── */}
            {adminTab === 'mldata' && adminSection === 'list' && (
              <View>
                <View style={s.jStatsRow}>
                  <View style={s.jStatCard}><Text style={s.jStatNum}>{myData.length}</Text><Text style={s.jStatLbl}>Data Points</Text></View>
                  <View style={s.jStatCard}><Text style={s.jStatNum}>{acc.includes('%') ? acc.split('%')[0].replace('~','')+'%' : '–'}</Text><Text style={s.jStatLbl}>Model Acc</Text></View>
                  <View style={s.jStatCard}><Text style={s.jStatNum}>{[...new Set(myData.map((d:any)=>d.name))].length}</Text><Text style={s.jStatLbl}>Crops</Text></View>
                </View>
                <TouchableOpacity style={s.exportBtn} onPress={exportCSV} activeOpacity={0.82}>
                  <Text style={s.exportBtnIcon}>📄</Text>
                  <View style={{flex:1}}>
                    <Text style={s.exportBtnTitle}>Download as PDF</Text>
                    <Text style={s.exportBtnSub}>All {myData.length} data point{myData.length!==1?'s':''} · opens share sheet</Text>
                  </View>
                  <Text style={{fontSize:18}}>↗️</Text>
                </TouchableOpacity>
                <View style={s.jTableHeader}>
                  <Text style={[s.jTableHCell, {flex:2}]}>Crop</Text>
                  <Text style={s.jTableHCell}>Actual 💰</Text>
                  <Text style={s.jTableHCell}>Wt</Text>
                  <Text style={s.jTableHCell}>Mut</Text>
                </View>
                {myData.map((d:any, i:number) => (
                  <TouchableOpacity key={`${d.id}-${i}`} style={[s.jTableRow, i%2===1&&{backgroundColor:'#f3faf3'}]} onPress={()=>openDetail(d)} activeOpacity={0.75}>
                    <View style={{flex:2, flexDirection:'row', alignItems:'center', gap:6}}>
                      {PLANT_IMAGES[d.name]
                        ? <Image source={PLANT_IMAGES[d.name]} style={{width:20, height:20}} resizeMode="contain"/>
                        : <Text style={{fontSize:14}}>🌱</Text>
                      }
                      <Text style={[s.jTableCell, {flex:1, fontWeight:'700', color:TD}]} numberOfLines={1}>{d.name}</Text>
                    </View>
                    <Text style={s.jTableCell}>{fmt(d.actualPrice)}</Text>
                    <Text style={s.jTableCell}>{d.actualWeight}kg</Text>
                    <Text style={s.jTableCell}>{d.mutationSum}×</Text>
                  </TouchableOpacity>
                ))}
                {myData.length===0 && (
                  <View style={s.jEmpty}>
                    <Text style={{fontSize:36,marginBottom:10}}>🌱</Text>
                    <Text style={s.jEmptyT}>No data points yet</Text>
                    <Text style={s.jEmptyS}>Add entries via the 🧠 AI button in Calculator</Text>
                  </View>
                )}
              </View>
            )}

            {/* ── ADD CROP FORM ── */}
            {adminSection === 'addCrop' && (
              <View>
                <View style={ads.adFormHeader}>
                  <Text style={ads.adFormTitle}>🌱 New Crop</Text>
                  <Text style={ads.adFormSub}>Fill in the details below and save</Text>
                </View>
                <View style={ads.adFormCard}>
                  {([
                    {label:'Crop Name', key:'name', placeholder:'e.g. Dragon Fruit'},
                    {label:'Emoji', key:'emoji', placeholder:'e.g. 🐉'},
                    {label:'Base Price ($)', key:'basePrice', placeholder:'e.g. 5000', numeric:true},
                    {label:'Base Weight (kg)', key:'baseWeight', placeholder:'e.g. 0.15', numeric:true},
                    {label:'Buy Price ($)', key:'buyPrice', placeholder:'e.g. 50000 (optional)', numeric:true},
                    {label:'Grow Time', key:'growTime', placeholder:'e.g. 2 hours'},
                    {label:'Lush Time', key:'lushTime', placeholder:'e.g. 8 hours'},
                    {label:'Strategy', key:'strategy', placeholder:'Farming tips…', multi:true},
                  ] as any[]).map((f:any) => (
                    <View key={f.key} style={ads.adFieldRow}>
                      <Text style={ads.adFieldLabel}>{f.label}</Text>
                      <TextInput style={[ads.adFieldInput, f.multi && {height:80, textAlignVertical:'top', paddingTop:10}]}
                        placeholder={f.placeholder} placeholderTextColor={TL}
                        value={(adminCropForm as any)[f.key]}
                        onChangeText={v => setAdminCropForm(p=>({...p,[f.key]:v}))}
                        keyboardType={f.numeric?'numeric':'default'} multiline={!!f.multi}/>
                    </View>
                  ))}
                  <View style={ads.adFieldRow}>
                    <Text style={ads.adFieldLabel}>Harvest Type</Text>
                    <View style={{flexDirection:'row', gap:8}}>
                      {['single','multi'].map(h=>(
                        <TouchableOpacity key={h} style={[ads.adPill, adminCropForm.harvestType===h && {backgroundColor:G, borderColor:G}]}
                          onPress={()=>setAdminCropForm(p=>({...p,harvestType:h}))}>
                          <Text style={[ads.adPillT, adminCropForm.harvestType===h && {color:W}]}>{h==='single'?'Single':'Multi'}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                  <View style={ads.adFieldRow}>
                    <Text style={ads.adFieldLabel}>Rarity</Text>
                    <View style={{flexDirection:'row', flexWrap:'wrap', gap:6}}>
                      {(['Common','Uncommon','Rare','Epic','Legendary'] as const).map(r=>(
                        <TouchableOpacity key={r} style={[ads.adPill, adminCropForm.rarity===r && {backgroundColor:RAR_C[r],borderColor:RAR_C[r]}]}
                          onPress={()=>setAdminCropForm(p=>({...p,rarity:r}))}>
                          <Text style={[ads.adPillT, adminCropForm.rarity===r && {color:W}]}>{r}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                  <TouchableOpacity style={{flexDirection:'row',alignItems:'center',gap:10,paddingVertical:10}}
                    onPress={()=>setAdminCropForm(p=>({...p,tba:!p.tba}))}>
                    <View style={[s.notifyCheck, adminCropForm.tba && s.notifyCheckOn]}>
                      {adminCropForm.tba && <Text style={{color:W,fontSize:10,fontWeight:'900'}}>✓</Text>}
                    </View>
                    <Text style={{fontSize:13,color:TD,fontWeight:'600'}}>Mark as TBA (coming soon)</Text>
                  </TouchableOpacity>
                </View>
                <TouchableOpacity style={ads.adSaveBtn} onPress={async()=>{
                  const {name,emoji,rarity,basePrice,baseWeight,tba,buyPrice,growTime,lushTime,harvestType,strategy}=adminCropForm;
                  if(!name.trim()||!emoji.trim()||!basePrice)return;
                  const bp=parseFloat(basePrice); const bw=parseFloat(baseWeight||'0.1');
                  const rarityTier=({Common:1,Uncommon:2,Rare:3,Epic:4,Legendary:5} as any)[rarity]??1;
                  await supabase.from('Crops').upsert([{name:name.trim(),emoji:emoji.trim(),rarity,rarity_tier:rarityTier,base_price:bp,base_weight:bw,sell_lush:bp*3,tba,buy_price:buyPrice?parseFloat(buyPrice):null,grow_time:growTime||null,lush_time:lushTime||null,harvest_type:harvestType,strategy:strategy||null,fruit_regrow:null,giant_chance:0.01}],{onConflict:'name'});
                  const {data}=await supabase.from('Crops').select('*').order('rarity_tier',{ascending:true});
                  if(data)setSupabaseCrops(data);
                  setAdminSection('list');
                }}><Text style={ads.adSaveBtnT}>Save Crop</Text></TouchableOpacity>
              </View>
            )}

            {/* ── ADD GEAR FORM ── */}
            {adminSection === 'addGear' && (
              <View>
                <View style={ads.adFormHeader}>
                  <Text style={ads.adFormTitle}>⚙️ New Gear</Text>
                  <Text style={ads.adFormSub}>Fill in the details below and save</Text>
                </View>
                <View style={ads.adFormCard}>
                  {([
                    {label:'Gear Name', key:'name', placeholder:'e.g. Golden Watering Can'},
                    {label:'Emoji', key:'emoji', placeholder:'e.g. 🏺'},
                    {label:'Description', key:'description', placeholder:'What does this gear do?', multi:true},
                  ] as any[]).map((f:any)=>(
                    <View key={f.key} style={ads.adFieldRow}>
                      <Text style={ads.adFieldLabel}>{f.label}</Text>
                      <TextInput style={[ads.adFieldInput, f.multi&&{height:80,textAlignVertical:'top',paddingTop:10}]}
                        placeholder={f.placeholder} placeholderTextColor={TL} multiline={!!f.multi}
                        value={(adminGearForm as any)[f.key]}
                        onChangeText={v=>setAdminGearForm(p=>({...p,[f.key]:v}))}/>
                    </View>
                  ))}
                  <View style={ads.adFieldRow}>
                    <Text style={ads.adFieldLabel}>Category</Text>
                    <View style={{flexDirection:'row', gap:8}}>
                      {['Basic','Advanced'].map(c=>(
                        <TouchableOpacity key={c} style={[ads.adPill, adminGearForm.category===c&&{backgroundColor:G,borderColor:G}]}
                          onPress={()=>setAdminGearForm(p=>({...p,category:c}))}>
                          <Text style={[ads.adPillT, adminGearForm.category===c&&{color:W}]}>{c}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                </View>
                <TouchableOpacity style={ads.adSaveBtn} onPress={async()=>{
                  const {name,emoji,description,category}=adminGearForm;
                  if(!name.trim()||!emoji.trim())return;
                  await supabase.from('Gears').upsert([{name:name.trim(),emoji:emoji.trim(),description:description.trim(),category}],{onConflict:'name'});
                  const {data}=await supabase.from('Gears').select('*');
                  if(data)setSupabaseGears(data);
                  setAdminSection('list');
                }}><Text style={ads.adSaveBtnT}>Save Gear</Text></TouchableOpacity>
              </View>
            )}

          </ScrollView>

          {/* ── BOTTOM BAR: logout ── */}
          {adminSection === 'list' && (
            <View style={ads.adBottomBar}>
              <TouchableOpacity style={ads.adLogoutBtn} onPress={()=>{ setAdminAuthed(false); setAdminPanelOpen(false); }}>
                <Text style={ads.adLogoutBtnT}>Sign Out</Text>
              </TouchableOpacity>
            </View>
          )}
        </SafeAreaView>

        {/* EDIT CROP MODAL */}
        <Modal visible={!!adminEditCrop} transparent animationType="slide" onRequestClose={() => setAdminEditCrop(null)}>
          <View style={{flex:1, backgroundColor:'rgba(0,0,0,0.45)', justifyContent:'flex-end'}}>
            <View style={[ads.adEditSheet, {maxHeight:'94%'}]}>
              <View style={ads.adEditSheetHandle}/>
              <View style={ads.adEditSheetHdr}>
                <View>
                  <Text style={ads.adEditSheetTitle}>Edit Crop</Text>
                  {adminEditCrop && <Text style={ads.adEditSheetSub}>{adminEditCrop.emoji} {adminEditCrop.name}</Text>}
                </View>
                <TouchableOpacity style={ads.adCloseBtn} onPress={() => setAdminEditCrop(null)}>
                  <Text style={ads.adCloseBtnT}>✕</Text>
                </TouchableOpacity>
              </View>
              {adminEditCrop && (
                <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:16,paddingBottom:40}}>
                  <View style={ads.adFormCard}>
                    {([
                      {label:'Name', key:'name', placeholder:'Crop name'},
                      {label:'Emoji', key:'emoji', placeholder:'🌱'},
                      {label:'Base Price ($)', key:'basePrice', placeholder:'0', numeric:true},
                      {label:'Base Weight (kg)', key:'baseWeight', placeholder:'0.1', numeric:true},
                      {label:'Buy Price ($)', key:'buyPrice', placeholder:'optional', numeric:true},
                      {label:'Grow Time', key:'growTime', placeholder:'e.g. 2 hours'},
                      {label:'Lush Time', key:'lushTime', placeholder:'e.g. 8 hours'},
                      {label:'Strategy', key:'strategy', placeholder:'Farming tips…', multi:true},
                    ] as any[]).map((f:any) => (
                      <View key={f.key} style={ads.adFieldRow}>
                        <Text style={ads.adFieldLabel}>{f.label}</Text>
                        <TextInput style={[ads.adFieldInput, f.multi&&{height:70,textAlignVertical:'top',paddingTop:8}]}
                          placeholder={f.placeholder} placeholderTextColor={TL}
                          value={adminEditCrop[f.key]??''} onChangeText={v=>setAdminEditCrop((p:any)=>({...p,[f.key]:v}))}
                          keyboardType={f.numeric?'numeric':'default'} multiline={!!f.multi}/>
                      </View>
                    ))}
                    <View style={ads.adFieldRow}>
                      <Text style={ads.adFieldLabel}>Rarity</Text>
                      <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>
                        {(['Common','Uncommon','Rare','Epic','Legendary'] as const).map(r=>(
                          <TouchableOpacity key={r} style={[ads.adPill,adminEditCrop.rarity===r&&{backgroundColor:RAR_C[r],borderColor:RAR_C[r]}]}
                            onPress={()=>setAdminEditCrop((p:any)=>({...p,rarity:r,rarity_tier:({Common:1,Uncommon:2,Rare:3,Epic:4,Legendary:5} as any)[r]}))}>
                            <Text style={[ads.adPillT,adminEditCrop.rarity===r&&{color:W}]}>{r}</Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    </View>
                    <View style={ads.adFieldRow}>
                      <Text style={ads.adFieldLabel}>Harvest</Text>
                      <View style={{flexDirection:'row',gap:8}}>
                        {['single','multi'].map(h=>(
                          <TouchableOpacity key={h} style={[ads.adPill,adminEditCrop.harvestType===h&&{backgroundColor:G,borderColor:G}]}
                            onPress={()=>setAdminEditCrop((p:any)=>({...p,harvestType:h}))}>
                            <Text style={[ads.adPillT,adminEditCrop.harvestType===h&&{color:W}]}>{h==='single'?'Single':'Multi'}</Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    </View>
                    <TouchableOpacity style={{flexDirection:'row',alignItems:'center',gap:10,paddingVertical:10}}
                      onPress={()=>setAdminEditCrop((p:any)=>({...p,tba:!p.tba}))}>
                      <View style={[s.notifyCheck,adminEditCrop.tba&&s.notifyCheckOn]}>{adminEditCrop.tba&&<Text style={{color:W,fontSize:10,fontWeight:'900'}}>✓</Text>}</View>
                      <Text style={{fontSize:13,color:TD,fontWeight:'600'}}>Mark as TBA</Text>
                    </TouchableOpacity>
                  </View>
                  <TouchableOpacity style={ads.adSaveBtn} onPress={async()=>{
                    const {name,emoji,rarity,basePrice,baseWeight,tba,buyPrice,growTime,lushTime,harvestType,strategy}=adminEditCrop;
                    const bp=parseFloat(basePrice)||0; const bw=parseFloat(baseWeight)||0.1;
                    const rarityTier=({Common:1,Uncommon:2,Rare:3,Epic:4,Legendary:5} as any)[rarity]??1;
                    await supabase.from('Crops').update({emoji,rarity,rarity_tier:rarityTier,base_price:bp,base_weight:bw,sell_lush:bp*3,tba,buy_price:buyPrice?parseFloat(buyPrice):null,grow_time:growTime||null,lush_time:lushTime||null,harvest_type:harvestType||'single',strategy:strategy||null}).eq('name',name);
                    const {data}=await supabase.from('Crops').select('*').order('rarity_tier',{ascending:true});
                    if(data)setSupabaseCrops(data);
                    setAdminEditCrop(null);
                  }}><Text style={ads.adSaveBtnT}>Save Changes</Text></TouchableOpacity>
                </ScrollView>
              )}
            </View>
          </View>
        </Modal>

        {/* EDIT GEAR MODAL */}
        <Modal visible={!!adminEditGear} transparent animationType="slide" onRequestClose={() => setAdminEditGear(null)}>
          <View style={{flex:1, backgroundColor:'rgba(0,0,0,0.45)', justifyContent:'flex-end'}}>
            <View style={ads.adEditSheet}>
              <View style={ads.adEditSheetHandle}/>
              <View style={ads.adEditSheetHdr}>
                <View>
                  <Text style={ads.adEditSheetTitle}>Edit Gear</Text>
                  {adminEditGear && <Text style={ads.adEditSheetSub}>{adminEditGear.emoji} {adminEditGear.name}</Text>}
                </View>
                <TouchableOpacity style={ads.adCloseBtn} onPress={() => setAdminEditGear(null)}>
                  <Text style={ads.adCloseBtnT}>✕</Text>
                </TouchableOpacity>
              </View>
              {adminEditGear && (
                <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:16,paddingBottom:40}}>
                  <View style={ads.adFormCard}>
                    {([
                      {label:'Name', key:'name', placeholder:'Gear name'},
                      {label:'Emoji', key:'emoji', placeholder:'⚙️'},
                      {label:'Description', key:'description', placeholder:'What does it do?', multi:true},
                    ] as any[]).map((f:any)=>(
                      <View key={f.key} style={ads.adFieldRow}>
                        <Text style={ads.adFieldLabel}>{f.label}</Text>
                        <TextInput style={[ads.adFieldInput,f.multi&&{height:70,textAlignVertical:'top',paddingTop:8}]}
                          placeholder={f.placeholder} placeholderTextColor={TL}
                          value={adminEditGear[f.key]??''} onChangeText={v=>setAdminEditGear((p:any)=>({...p,[f.key]:v}))} multiline={!!f.multi}/>
                      </View>
                    ))}
                    <View style={ads.adFieldRow}>
                      <Text style={ads.adFieldLabel}>Category</Text>
                      <View style={{flexDirection:'row',gap:8}}>
                        {['Basic','Advanced'].map(c=>(
                          <TouchableOpacity key={c} style={[ads.adPill,adminEditGear.category===c&&{backgroundColor:G,borderColor:G}]}
                            onPress={()=>setAdminEditGear((p:any)=>({...p,category:c}))}>
                            <Text style={[ads.adPillT,adminEditGear.category===c&&{color:W}]}>{c}</Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    </View>
                  </View>
                  <TouchableOpacity style={[ads.adSaveBtn, GEARS_STATIC.some(g=>g.name===adminEditGear.name)&&{backgroundColor:TM}]} onPress={async()=>{
                    const {name,emoji,description,category}=adminEditGear;
                    if(GEARS_STATIC.some(g=>g.name===name)){setAdminEditGear(null);return;}
                    await supabase.from('Gears').update({emoji,description,category}).eq('name',name);
                    const {data}=await supabase.from('Gears').select('*');
                    if(data)setSupabaseGears(data);
                    setAdminEditGear(null);
                  }}><Text style={ads.adSaveBtnT}>{GEARS_STATIC.some(g=>g.name===adminEditGear.name)?'Close (built-in, read-only)':'Save Changes'}</Text></TouchableOpacity>
                </ScrollView>
              )}
            </View>
          </View>
        </Modal>

        {/* CONFIRM DELETE MODAL */}
        <Modal visible={adminConfirmDelete} transparent animationType="fade" onRequestClose={() => setAdminConfirmDelete(false)}>
          <View style={{flex:1, backgroundColor:'rgba(0,0,0,0.5)', justifyContent:'center', padding:28}}>
            <View style={ads.adConfirmSheet}>
              <View style={[ads.adConfirmIcon,{backgroundColor:'#fff0f0'}]}>
                <Text style={{fontSize:32}}>🗑</Text>
              </View>
              <Text style={ads.adConfirmTitle}>Delete {adminDeleteSelected.length} item{adminDeleteSelected.length!==1?'s':''}?</Text>
              <Text style={ads.adConfirmSub}>This action cannot be undone. The selected entries will be permanently removed.</Text>
              <View style={{flexDirection:'row', gap:10, marginTop:20}}>
                <TouchableOpacity style={ads.adConfirmCancel} onPress={() => setAdminConfirmDelete(false)}>
                  <Text style={ads.adConfirmCancelT}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={ads.adConfirmDel} onPress={async()=>{
                  if(adminTab==='plants'){
                    await supabase.from('Crops').delete().in('name',adminDeleteSelected);
                    const {data}=await supabase.from('Crops').select('*').order('rarity_tier',{ascending:true});
                    if(data)setSupabaseCrops(data);
                  } else {
                    await supabase.from('Gears').delete().in('name',adminDeleteSelected);
                    const {data}=await supabase.from('Gears').select('*');
                    if(data)setSupabaseGears(data);
                  }
                  setAdminDeleteSelected([]); setAdminDeleteMode(false); setAdminConfirmDelete(false);
                }}><Text style={ads.adConfirmDelT}>Delete</Text></TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

      </Modal>

      {/* NOTIFICATION BELL MODAL */}
      <Modal visible={notifyModalOpen} transparent animationType="fade" onRequestClose={() => setNotifyModalOpen(false)}>
        <View style={{flex:1, backgroundColor:'rgba(0,0,0,0.55)', justifyContent:'center', alignItems:'center', padding:20}}>
          <View style={s.notifySheet}>
            <View style={s.notifyHdr}>
              <Text style={s.notifyTitle}>🔔 Stock Alerts</Text>
              <Text style={s.notifySub}>Notify me when these are in stock</Text>
            </View>
            <Text style={[s.secT, {marginBottom:6}]}>Plants</Text>
            <ScrollView style={{maxHeight:160}} showsVerticalScrollIndicator={false}>
              {CROPS.filter(c=>!c.tba).map(c => (
                <TouchableOpacity key={'p-'+c.name} style={s.notifyRow}
                  onPress={() => setNotifyDraft(d => ({...d, plants: d.plants.includes(c.name) ? d.plants.filter(x=>x!==c.name) : [...d.plants, c.name]}))}
                >
                  <View style={[s.notifyCheck, notifyDraft.plants.includes(c.name) && s.notifyCheckOn]}>
                    {notifyDraft.plants.includes(c.name) && <Text style={{color:W,fontSize:10,fontWeight:'900'}}>✓</Text>}
                  </View>
                  <Text style={{fontSize:13}}>{c.emoji}</Text>
                  <Text style={s.notifyItemT}>{c.name}</Text>
                  <View style={[s.rarBadge,{backgroundColor:RAR_C[c.rarity]+'22'}]}>
                    <Text style={[s.rarBadgeT,{color:RAR_C[c.rarity]}]}>{c.rarity}</Text>
                  </View>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <Text style={[s.secT, {marginTop:12, marginBottom:6}]}>Gears</Text>
            <ScrollView style={{maxHeight:120}} showsVerticalScrollIndicator={false}>
              {['Watering Can','Trowel','Hoe','Rake','Shovel','Sprinkler','Harvesting Bell'].map(g => (
                <TouchableOpacity key={'g-'+g} style={s.notifyRow}
                  onPress={() => setNotifyDraft(d => ({...d, gears: d.gears.includes(g) ? d.gears.filter(x=>x!==g) : [...d.gears, g]}))}
                >
                  <View style={[s.notifyCheck, notifyDraft.gears.includes(g) && s.notifyCheckOn]}>
                    {notifyDraft.gears.includes(g) && <Text style={{color:W,fontSize:10,fontWeight:'900'}}>✓</Text>}
                  </View>
                  <Text style={{fontSize:13}}>⚙️</Text>
                  <Text style={s.notifyItemT}>{g}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <View style={s.notifyActions}>
              <TouchableOpacity style={s.notifyCancel} onPress={() => setNotifyModalOpen(false)}>
                <Text style={s.notifyCancelT}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={s.notifyConfirm} onPress={() => { setWatchedPlants(notifyDraft.plants); setWatchedGears(notifyDraft.gears); setNotifyModalOpen(false); }}>
                <Text style={s.notifyConfirmT}>🔔 Save ({notifyDraft.plants.length + notifyDraft.gears.length})</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* CROP PROFILE MODAL */}

      <Modal visible={cropProfileOpen} transparent animationType="none" onRequestClose={closeCropProfile}>
        <View style={{flex:1}}>
          <TouchableOpacity style={StyleSheet.absoluteFillObject} activeOpacity={1} onPress={closeCropProfile}/>
          <Animated.View style={[StyleSheet.absoluteFillObject, {backgroundColor:'rgba(0,0,0,0.6)', opacity:cropProfileBackdropAnim}]} pointerEvents="none"/>
          {(() => {
            // Try Supabase data first, fallback to hardcoded
            const sbCrop = supabaseCrops.find(c=>c.name===selCropName);
            const hardcodedCrop = !sbCrop ? CROPS.find(c=>c.name===selCropName) : undefined;
            
            // Extract profile data from Supabase crop if available, otherwise use CROP_PROFILES
            const prof = sbCrop && (sbCrop.buy_price != null || sbCrop.grow_time != null) ? {
              buyPrice: sbCrop.buy_price ?? undefined,
              sellLush: sbCrop.sell_lush ?? 0,
              growTime: sbCrop.grow_time ?? undefined,
              lushTime: sbCrop.lush_time ?? undefined,
              harvestType: sbCrop.harvest_type ?? undefined,
              fruitRegrow: sbCrop.fruit_regrow ?? undefined,
              giantChance: sbCrop.giant_chance ?? 0.01,
              strategy: sbCrop.strategy ?? undefined,
            } : (selCropName ? CROP_PROFILES[selCropName] : null);
            
            const rarity = sbCrop?.rarity || hardcodedCrop?.rarity || 'Common';
            const rc   = RAR_C[rarity as keyof typeof RAR_C] || G;
            const img  = selCropName ? PLANT_IMG[selCropName] : null;
            const basePrice = sbCrop?.base_price ?? hardcodedCrop?.basePrice ?? 0;
            const baseWeight = sbCrop?.base_weight ?? hardcodedCrop?.baseWeight ?? 0;
            const rarityTier = sbCrop?.rarity_tier ?? hardcodedCrop?.rarityTier ?? 1;
            const isTba = sbCrop?.tba ?? hardcodedCrop?.tba ?? false;
            return (
              <Animated.View style={[s.sheet, s.cpSheet, {
                transform:[{translateY: cropProfileSlideAnim.interpolate({inputRange:[0,1],outputRange:[900,0]})}],
                opacity: cropProfileSlideAnim,
              }]}>
                <View style={s.handle}/>
                {/* Hero */}
                <View style={[s.cpHero, {backgroundColor:rc+'18'}]}>
                  {img && <Image source={img} style={s.cpHeroImg} resizeMode="contain"/>}
                  <View style={{flex:1, paddingLeft:14}}>
                    <Text style={s.cpName}>{selCropName}</Text>
                    <View style={{flexDirection:'row', gap:6, flexWrap:'wrap', marginTop:5}}>
                      <View style={[s.cpBadge, {backgroundColor:rc+'22', borderColor:rc+'55'}]}>
                        <Text style={[s.cpBadgeT, {color:rc}]}>{rarity}</Text>
                      </View>
                      {prof && (
                        <View style={[s.cpBadge, {backgroundColor: prof.harvestType==='multi'?'#e8f5e9':'#fff3e0', borderColor: prof.harvestType==='multi'?'#a5d6a7':'#ffcc80'}]}>
                          <Text style={[s.cpBadgeT, {color: prof.harvestType==='multi'?G:'#e65100'}]}>
                            {prof.harvestType==='multi'?'🔄 Multi-Harvest':'⚡ Single-Harvest'}
                          </Text>
                        </View>
                      )}
                    </View>
                  </View>
                  <TouchableOpacity style={s.closeBtn} onPress={closeCropProfile}>
                    <Text style={{fontSize:13,color:TM,fontWeight:'800'}}>✕</Text>
                  </TouchableOpacity>
                </View>

                <ScrollView style={{flex:1}} showsVerticalScrollIndicator={false} contentContainerStyle={{paddingBottom:32}}>
                  {/* Stats grid */}
                  <View style={s.cpStatsGrid}>
                    {prof?.buyPrice != null && (
                      <View style={s.cpStat}><Text style={s.cpStatVal}>{fmt(prof.buyPrice)} $</Text><Text style={s.cpStatLbl}>Seed Cost</Text></View>
                    )}
                    {prof?.buyPrice == null && prof && (
                      <View style={s.cpStat}><Text style={[s.cpStatVal, {fontSize:11}]}>Seed Pack</Text><Text style={s.cpStatLbl}>How to Get</Text></View>
                    )}
                    <View style={s.cpStat}><Text style={s.cpStatVal}>{basePrice>0 ? fmt(basePrice)+' $' : '—'}</Text><Text style={s.cpStatLbl}>Base Price</Text></View>
                    <View style={s.cpStat}><Text style={[s.cpStatVal, {color:G}]}>{prof ? fmt(prof.sellLush)+' $' : (basePrice>0 ? fmt(basePrice*3)+' $' : '—')}</Text><Text style={s.cpStatLbl}>Sell @ Lush 3×</Text></View>
                    <View style={s.cpStat}><Text style={s.cpStatVal}>{baseWeight} kg</Text><Text style={s.cpStatLbl}>Base Weight</Text></View>
                    {prof?.growTime && <View style={s.cpStat}><Text style={s.cpStatVal}>{prof.growTime}</Text><Text style={s.cpStatLbl}>Grow Time</Text></View>}
                    {prof?.lushTime && <View style={s.cpStat}><Text style={s.cpStatVal}>{prof.lushTime}</Text><Text style={s.cpStatLbl}>Time to Lush</Text></View>}
                    {prof?.fruitRegrow && <View style={s.cpStat}><Text style={[s.cpStatVal, {color:'#1565c0'}]}>{prof.fruitRegrow}</Text><Text style={s.cpStatLbl}>Fruit Regrow</Text></View>}
                    {prof?.giantChance != null && <View style={s.cpStat}><Text style={s.cpStatVal}>{(prof.giantChance*100).toFixed(0)}%</Text><Text style={s.cpStatLbl}>Giant Chance</Text></View>}
                  </View>

                  {/* Strategy */}
                  {prof?.strategy ? (
                    <View style={s.cpStratCard}>
                      <Text style={s.cpStratTitle}>💡 Strategy</Text>
                      <Text style={s.cpStratText}>{prof.strategy}</Text>
                    </View>
                  ) : (
                    <View style={[s.cpStratCard, {borderColor:'#e0e0e0'}]}>
                      <Text style={[s.cpStratTitle, {color:TL}]}>📋 Basic Info</Text>
                      <Text style={s.cpStratText}>Rarity: {rarity} · Tier {rarityTier} · Base weight {baseWeight} kg{isTba?' · TBA — not yet released':''}</Text>
                    </View>
                  )}

                  {/* Mutation combos */}
                  {prof && (
                    <View style={{marginTop:14, paddingHorizontal:2}}>
                      <Text style={s.cpMutTitle}>⚡ Best Mutation Combos</Text>
                      {MUTATIONS
                        .filter(m=>!m.isCombo)
                        .sort((a,b)=>b.value-a.value)
                        .map(m => {
                          const val = prof.sellLush * (1 + m.value);
                          const mc  = MUT_C[m.rarity as keyof typeof MUT_C] ?? G;
                          return (
                            <View key={m.id} style={[s.cpMutRow, {borderLeftColor:mc}]}>
                              <Text style={{fontSize:18}}>{m.weather}</Text>
                              <View style={{flex:1, paddingHorizontal:10}}>
                                <Text style={s.cpMutName}>{m.name}</Text>
                                <Text style={{fontSize:10,color:TL}}>{m.trigger} · ×{m.value}</Text>
                              </View>
                              <View style={[s.cpMutVal, {backgroundColor:mc+'18'}]}>
                                <Text style={[s.cpMutValT, {color:mc}]}>~{fmt(Math.round(val))} $</Text>
                              </View>
                            </View>
                          );
                        })}
                    </View>
                  )}

                  {/* Tip */}
                  <View style={s.cpTip}>
                    <Text style={s.cpTipT}>💰 Tap a crop in Calculator to run price predictions</Text>
                  </View>
                </ScrollView>
              </Animated.View>
            );
          })()}
        </View>
      </Modal>

      {/* AI CHATBOT MODAL */}
      <Modal visible={aiOpen} transparent animationType="none" onRequestClose={closeAI}>
        <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==='ios'?'padding':'height'} keyboardVerticalOffset={0}>
          <View style={{flex:1}}>
            <TouchableOpacity style={StyleSheet.absoluteFillObject} activeOpacity={1} onPress={closeAI}/>
            <Animated.View style={[StyleSheet.absoluteFillObject, {backgroundColor:'rgba(0,0,0,0.55)', opacity: aiBackdropAnim}]} pointerEvents="none"/>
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
                        sendChat(history);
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
                      sendChat(history);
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
                      sendChat(history);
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
      <Modal visible={!!detailE} transparent animationType="none" onRequestClose={closeDetail}>
        <KeyboardAvoidingView style={{flex:1, justifyContent:'flex-end'}} behavior={Platform.OS==='ios'?'padding':'height'} keyboardVerticalOffset={0}>
          <TouchableOpacity style={StyleSheet.absoluteFillObject} activeOpacity={1} onPress={closeDetail}/>
          <Animated.View style={[StyleSheet.absoluteFillObject, {backgroundColor:'rgba(0,0,0,0.55)', opacity: detailBackdropAnim}]} pointerEvents="none"/>
          {detailE && (
            <Animated.View style={[s.sheet, {paddingBottom:0,
              transform:[{translateY: detailSlideAnim.interpolate({inputRange:[0,1],outputRange:[700,0]})}],
            }]}>
              <View style={s.handle}/>
              {/* Header */}
              <View style={[s.mHdr,{marginBottom:4, alignItems:'center'}]}>
                {PLANT_IMAGES[detailE.name] && (
                  <Image source={PLANT_IMAGES[detailE.name]} style={{width:44, height:44, borderRadius:10, marginRight:10, backgroundColor:GL}} resizeMode="contain"/>
                )}
                <View style={{flex:1}}>
                  <Text style={[s.mTitle,{fontSize:20}]}>{detailE.name}</Text>
                  <Text style={{fontSize:11,color:TL,marginTop:2}}>{detailEditMode ? '✏️ Editing — tap Save when done' : 'Full crop data point'}</Text>
                </View>
                {!detailEditMode ? (
                  <TouchableOpacity
                    style={{marginRight:8, width:36, height:36, borderRadius:12, backgroundColor:'#f0faf0', alignItems:'center', justifyContent:'center', borderWidth:1.5, borderColor:GM}}
                    onPress={() => { setDetailEditVals({actualPrice:String(detailE.actualPrice), actualWeight:String(detailE.actualWeight), mutationSum:String(detailE.mutationSum), variantMult:String(detailE.variantMult)}); setDetailEditMode(true); }}>
                    <Text style={{fontSize:16}}>✏️</Text>
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    style={{marginRight:8, paddingHorizontal:16, paddingVertical:8, borderRadius:12, backgroundColor:G, shadowColor:G, shadowOffset:{width:0,height:2}, shadowOpacity:0.3, shadowRadius:4, elevation:2}}
                    onPress={() => {
                      const updated: TrainingEntry = {
                        ...detailE,
                        actualPrice:  parseFloat(detailEditVals.actualPrice)  || detailE.actualPrice,
                        actualWeight: parseFloat(detailEditVals.actualWeight) || detailE.actualWeight,
                        mutationSum:  parseFloat(detailEditVals.mutationSum)  || detailE.mutationSum,
                        variantMult:  parseFloat(detailEditVals.variantMult)  || detailE.variantMult,
                      };
                      setMyData(prev => prev.map(e => e.id === updated.id ? updated : e));
                      setDetailE(updated);
                      setDetailEditMode(false);
                    }}>
                    <Text style={{color:W, fontWeight:'900', fontSize:13}}>Save</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity style={s.closeBtn} onPress={closeDetail}>
                  <Text style={{fontSize:13,color:G,fontWeight:'800'}}>✕</Text>
                </TouchableOpacity>
              </View>

              {/* Edit fields */}
              {detailEditMode && (
                <View style={{paddingHorizontal:16, paddingBottom:12, borderBottomWidth:1, borderBottomColor:'#eef4ee'}}>
                  {([
                    {key:'actualPrice',  label:'Actual Sell Price', icon:'💰'},
                    {key:'actualWeight', label:'Actual Weight (kg)', icon:'⚖️'},
                    {key:'mutationSum',  label:'Mutation Sum (×)',  icon:'🧬'},
                    {key:'variantMult',  label:'Variant Mult (×)',  icon:'🎨'},
                  ] as const).map(f => (
                    <View key={f.key} style={{flexDirection:'row', alignItems:'center', gap:10, marginBottom:10}}>
                      <Text style={{fontSize:20, width:28, textAlign:'center'}}>{f.icon}</Text>
                      <View style={{flex:1}}>
                        <Text style={{fontSize:10, color:TL, fontWeight:'700', marginBottom:3}}>{f.label.toUpperCase()}</Text>
                        <TextInput
                          style={{backgroundColor:GL, borderRadius:10, borderWidth:1.5, borderColor:GM, paddingHorizontal:12, paddingVertical:8, fontSize:15, fontWeight:'800', color:TD}}
                          value={(detailEditVals as any)[f.key]}
                          onChangeText={v => setDetailEditVals(p => ({...p, [f.key]:v}))}
                          keyboardType="numeric"
                          placeholderTextColor={TL}
                        />
                      </View>
                    </View>
                  ))}
                </View>
              )}

              <ScrollView style={{maxHeight: detailEditMode ? SH*0.32 : SH*0.66}} contentContainerStyle={{paddingBottom:32, paddingHorizontal:16}} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
                {/* Hero — plant image + sell price side by side */}
                <View style={{flexDirection:'row', gap:12, marginBottom:14, marginTop:10}}>
                  {PLANT_IMAGES[detailE.name] ? (
                    <Image source={PLANT_IMAGES[detailE.name]} style={{width:82, height:82, borderRadius:18, backgroundColor:GL, borderWidth:1.5, borderColor:GM}} resizeMode="contain"/>
                  ) : (
                    <View style={{width:82, height:82, borderRadius:18, backgroundColor:GL, alignItems:'center', justifyContent:'center', borderWidth:1.5, borderColor:GM}}>
                      <Text style={{fontSize:38}}>🌱</Text>
                    </View>
                  )}
                  <View style={{flex:1, backgroundColor:G, borderRadius:16, padding:14, justifyContent:'center', alignItems:'center'}}>
                    <Text style={{fontSize:9,color:'#a5d6a7',letterSpacing:2,fontWeight:'700'}}>ACTUAL SELL PRICE</Text>
                    <Text style={{fontSize:26,fontWeight:'900',color:W,marginTop:2}}>💰 {detailE.actualPrice.toLocaleString()}</Text>
                    <Text style={{fontSize:10,color:'#a5d6a7',marginTop:1}}>shillings</Text>
                  </View>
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
                      <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginTop:10,paddingTop:8,borderTopWidth:1.5,borderTopColor:'rgba(255,255,255,0.2)'}}>
                        <Text style={{fontSize:12,color:'#a5d6a7',fontWeight:'700'}}>1 (base) + {detailE.mutationNames.length} mutation{detailE.mutationNames.length!==1?'s':''}</Text>
                        <View style={{backgroundColor:G,borderRadius:10,paddingHorizontal:14,paddingVertical:6}}>
                          <Text style={{fontSize:16,fontWeight:'900',color:W}}>= ×{(1 + detailE.mutationSum).toFixed(2)}</Text>
                        </View>
                      </View>
                    </>
                  ) : (
                    <>
                      <Text style={{fontSize:11,color:'#81c784',marginBottom:8,lineHeight:16}}>Individual mutations were not recorded for this entry.{'\n'}Only the total sum is available.</Text>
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
                {/* Delete entry */}
                <TouchableOpacity
                  style={{marginTop:20, borderRadius:12, paddingVertical:13, alignItems:'center', borderWidth:1.5, borderColor:'#ffcdd2', backgroundColor:'#fff5f5', flexDirection:'row', justifyContent:'center', gap:8}}
                  onPress={() => { setMyData(prev => prev.filter(e => e.id !== detailE.id)); closeDetail(); }}>
                  <Text style={{fontSize:14}}>🗑️</Text>
                  <Text style={{color:WARN, fontWeight:'800', fontSize:13}}>Delete this entry</Text>
                </TouchableOpacity>
              </ScrollView>
            </Animated.View>
          )}
        </KeyboardAvoidingView>
      </Modal>
      <Modal visible={addMode} transparent animationType="none" onRequestClose={closeAdd}>
        <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==='ios'?'padding':'height'} keyboardVerticalOffset={0}>
          <View style={{flex:1}}>
            <TouchableOpacity style={StyleSheet.absoluteFillObject} activeOpacity={1} onPress={closeAdd}/>
            <Animated.View style={[StyleSheet.absoluteFillObject, {backgroundColor:'rgba(0,0,0,0.55)', opacity: addBackdropAnim}]} pointerEvents="none"/>
            <Animated.View style={[s.sheet, {
              transform:[{translateY: addSlideAnim.interpolate({inputRange:[0,1],outputRange:[700,0]})}],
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
                      onPress={async ()=>{
                        if (!newE || newE.actualPrice <= 0) return;
                        // 1. Save locally for journal
                        setMyData(p => [...p, newE]);
                        // 2. Push to Supabase cloud for ML model (omit local id; Supabase auto-assigns int8)
                        const { id: _omit, ...rowWithoutId } = entryToRow(newE);
                        const { error } = await supabase.from('GH Data').insert(rowWithoutId);
                        if (!error) setTData(p => [...p, newE]);
                        else console.warn('[GH Data insert error]', error.message);
                        closeAdd();
                      }}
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

// ─── STOCK TIMER CIRCLE ───────────────────────────────────────────────────
const TIMER_R    = 20;
const TIMER_CIRC = 2 * Math.PI * TIMER_R; // ~125.66
function StockTimerCircle({ secs }: { secs: number }) {
  const fraction   = secs / 300;                     // 1.0 = full, 0 = empty
  const dashOffset = TIMER_CIRC * (1 - fraction);    // drains as time passes
  const mins       = Math.floor(secs / 60);
  const ss         = secs % 60;
  const urgent     = secs <= 60;
  const col        = urgent ? '#e53935' : G;
  return (
    <View style={{width:50, height:50, alignItems:'center', justifyContent:'center'}}>
      <Svg width={50} height={50} style={{position:'absolute'}}>
        <SvgCircle cx={25} cy={25} r={TIMER_R} stroke={GM} strokeWidth={3} fill="none" />
        <SvgCircle
          cx={25} cy={25} r={TIMER_R}
          stroke={col} strokeWidth={3} fill="none"
          strokeDasharray={`${TIMER_CIRC}`}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
          transform="rotate(-90 25 25)"
        />
      </Svg>
      <Text style={{fontSize:9, fontWeight:'900', color:col, letterSpacing:-0.2}}>
        {mins}:{ss < 10 ? '0'+ss : ss}
      </Text>
    </View>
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
  safe:         {flex:1, backgroundColor:'#f5faf5'},
  header:       {flexDirection:'row', alignItems:'center', justifyContent:'space-between', paddingHorizontal:18, paddingVertical:13, backgroundColor:W, shadowColor:'#000', shadowOffset:{width:0,height:1}, shadowOpacity:0.06, shadowRadius:4, elevation:3},
  hL:           {flexDirection:'row', alignItems:'center', gap:10},
  hTitle:       {fontSize:17, fontWeight:'800', color:G, letterSpacing:-0.2},
  hSub:         {fontSize:10, color:TL, marginTop:1},
  aiBtn:        {backgroundColor:G, borderRadius:22, paddingHorizontal:16, paddingVertical:8, shadowColor:G, shadowOffset:{width:0,height:2}, shadowOpacity:0.3, shadowRadius:4, elevation:3},
  aiBtnT:       {fontSize:13, fontWeight:'800', color:W, letterSpacing:0.2},

  priceCard:    {backgroundColor:G, marginHorizontal:14, marginTop:12, borderRadius:22, padding:18, elevation:8, shadowColor:G, shadowOffset:{width:0,height:5}, shadowOpacity:0.35, shadowRadius:12},
  priceInner:   {flexDirection:'row', alignItems:'center', gap:14},
  pLab:         {fontSize:9, color:'rgba(165,214,167,0.9)', letterSpacing:2.5, fontWeight:'700'},
  pMain:        {fontSize:28, fontWeight:'900', color:W, marginTop:3, letterSpacing:-0.5},
  pRange:       {fontSize:11, color:'rgba(165,214,167,0.85)', marginTop:3},
  pAcc:         {fontSize:9, color:'rgba(129,199,132,0.9)', marginTop:3},
  ph:           {alignItems:'center', paddingVertical:10},
  phT:          {fontSize:13, color:'rgba(165,214,167,0.9)', fontWeight:'600'},

  innerBar:     {backgroundColor:W, borderBottomWidth:1, borderBottomColor:'#edf7ed', paddingTop:8, shadowColor:'#000', shadowOffset:{width:0,height:1}, shadowOpacity:0.04, shadowRadius:3, elevation:1},
  innerTabs:    {flexDirection:'row', paddingHorizontal:14, gap:6, justifyContent:'center'},
  iTab:         {flexDirection:'row', alignItems:'center', gap:5, paddingHorizontal:16, paddingVertical:9, borderRadius:22, position:'relative'},
  iTabA:        {backgroundColor:'#eef8ee'},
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
  scrollC:      {paddingHorizontal:14, paddingTop:14, paddingBottom:100},

  cropGrid:     {flexDirection:'row', flexWrap:'wrap', gap:10},
  cropCard:     {width:'30%', alignItems:'center', padding:10, borderRadius:16, borderWidth:1.5, borderColor:'#e2efe2', backgroundColor:W, position:'relative', shadowColor:'#000', shadowOffset:{width:0,height:1}, shadowOpacity:0.04, shadowRadius:3, elevation:1},
  tbaBadge:     {position:'absolute', top:4, right:4, backgroundColor:'#fff9c4', borderRadius:5, paddingHorizontal:4, paddingVertical:1},
  aDot:         {position:'absolute', top:5, left:5, width:7, height:7, borderRadius:4},
  cName:        {fontSize:11, fontWeight:'700', color:TD, marginTop:5, textAlign:'center'},
  cRar:         {fontSize:9, fontWeight:'600', marginTop:2},

  infoBanner:   {backgroundColor:GL, borderRadius:12, padding:12, marginBottom:12, borderWidth:1, borderColor:GM},
  mutSum:       {flexDirection:'row', alignItems:'center', backgroundColor:W, borderRadius:12, padding:14, marginBottom:12, borderWidth:2, borderColor:G},
  mutSectionHdr:{flexDirection:'row', alignItems:'center', gap:7, marginBottom:10},
  clearBtn:     {backgroundColor:GL, borderRadius:8, paddingHorizontal:14, paddingVertical:8},
  mutRow:       {flexDirection:'row', alignItems:'center', backgroundColor:W, borderRadius:14, padding:13, marginBottom:8, borderWidth:1.5, borderColor:'#e8f0e8', gap:10, shadowColor:'#000', shadowOffset:{width:0,height:1}, shadowOpacity:0.03, shadowRadius:2, elevation:1},
  mutChk:       {width:26, height:26, borderRadius:8, borderWidth:2, borderColor:'#d1e6d1', alignItems:'center', justifyContent:'center', flexShrink:0},
  mutName:      {fontSize:14, fontWeight:'700', color:TD},
  coBadge:      {backgroundColor:'#fff3e0', borderRadius:5, paddingHorizontal:5, paddingVertical:1},
  mutBadge:     {borderRadius:10, paddingHorizontal:10, paddingVertical:6, borderWidth:1.5, flexShrink:0},
  mutBadgeT:    {fontSize:14, fontWeight:'800'},

  secT:         {fontSize:13, fontWeight:'800', color:TD, marginBottom:10, letterSpacing:0.1},
  weightCard:   {backgroundColor:W, borderRadius:16, padding:18, borderWidth:1.5, borderColor:'#e2efe2', flexDirection:'row', alignItems:'center', gap:12, shadowColor:'#000', shadowOffset:{width:0,height:1}, shadowOpacity:0.05, shadowRadius:4, elevation:1},
  weightIn:     {flex:1, fontSize:40, fontWeight:'900', color:G, textAlign:'center', padding:0},
  optCard:      {flex:1, alignItems:'center', padding:14, borderRadius:14, borderWidth:1.5, borderColor:'#e2efe2', backgroundColor:W, shadowColor:'#000', shadowOffset:{width:0,height:1}, shadowOpacity:0.04, shadowRadius:3, elevation:1},
  optCardA:     {borderColor:G, backgroundColor:'#eef8ee'},
  optName:      {fontSize:12, fontWeight:'700', color:TD, marginTop:5},
  optVal:       {fontSize:13, color:TM, marginTop:2},

  bellBtn:       {width:38, height:38, borderRadius:19, backgroundColor:GL, borderWidth:1.5, borderColor:GM, alignItems:'center', justifyContent:'center'},
  bellBtnActive: {backgroundColor:'#fff8e1', borderColor:'#ffc107'},
  bellBadge:     {position:'absolute', top:-4, right:-4, backgroundColor:WARN, borderRadius:8, minWidth:16, height:16, alignItems:'center', justifyContent:'center', paddingHorizontal:2},
  bellBadgeT:    {fontSize:8, color:W, fontWeight:'900'},

  notifySheet:   {backgroundColor:W, borderRadius:20, padding:20, width:'100%', maxHeight:'88%', shadowColor:'#000', shadowOffset:{width:0,height:8}, shadowOpacity:0.18, shadowRadius:24, elevation:20},
  notifyHdr:     {marginBottom:14},
  notifyTitle:   {fontSize:17, fontWeight:'900', color:G},
  notifySub:     {fontSize:12, color:TM, marginTop:3},
  notifyRow:     {flexDirection:'row', alignItems:'center', gap:8, paddingVertical:8, borderBottomWidth:1, borderBottomColor:GM+'60'},
  notifyCheck:   {width:22, height:22, borderRadius:6, borderWidth:2, borderColor:GM, alignItems:'center', justifyContent:'center', flexShrink:0},
  notifyCheckOn: {backgroundColor:G, borderColor:G},
  notifyItemT:   {flex:1, fontSize:13, color:TD, fontWeight:'600'},
  rarBadge:      {borderRadius:6, paddingHorizontal:6, paddingVertical:2},
  rarBadgeT:     {fontSize:10, fontWeight:'700'},
  notifyActions: {flexDirection:'row', gap:10, marginTop:16},
  notifyCancel:  {flex:1, alignItems:'center', paddingVertical:12, borderRadius:12, borderWidth:1.5, borderColor:GM, backgroundColor:GL},
  notifyCancelT: {fontSize:13, fontWeight:'700', color:TM},
  notifyConfirm: {flex:2, alignItems:'center', paddingVertical:12, borderRadius:12, backgroundColor:G},
  notifyConfirmT:{fontSize:13, fontWeight:'800', color:W},

  adminSheet:    {backgroundColor:W, borderRadius:20, padding:22, width:'100%', shadowColor:'#000', shadowOffset:{width:0,height:10}, shadowOpacity:0.2, shadowRadius:28, elevation:24},
  adminTitle:    {fontSize:18, fontWeight:'900', color:G},
  adminSub:      {fontSize:12, color:TM, marginTop:3},
  adminInput:    {borderWidth:1.5, borderColor:GM, borderRadius:12, paddingHorizontal:14, paddingVertical:11, fontSize:14, color:TD, backgroundColor:GL},
  adminLabel:    {fontSize:12, fontWeight:'700', color:TM, marginBottom:5},
  adminMenuBtn:  {flexDirection:'row', alignItems:'center', gap:12, padding:16, borderRadius:14, borderWidth:1.5, borderColor:GM, backgroundColor:GL},
  adminRarBtn:   {paddingHorizontal:12, paddingVertical:7, borderRadius:10, borderWidth:1.5, borderColor:GM, backgroundColor:GL},
  adminRarBtnT:  {fontSize:12, fontWeight:'700', color:TM},

  bottomBarWrap:{backgroundColor:W, overflow:'visible'},
  bottomBar:    {flexDirection:'row', alignItems:'flex-end', backgroundColor:W, height:58, position:'relative', overflow:'visible', shadowColor:'#000', shadowOffset:{width:0,height:-2}, shadowOpacity:0.06, shadowRadius:8, elevation:10, paddingBottom:4, paddingHorizontal:0},
  bItem:        {flex:1, alignItems:'center', gap:2},
  bIconWrap:    {width:64, height:64, borderRadius:32, alignItems:'center', justifyContent:'center'},
  bIconWrapSm:  {width:36, height:36, alignItems:'center', justifyContent:'center'},
  bLbl:         {fontSize:10, color:TL, fontWeight:'600'},
  navCircle:    {position:'absolute', top:-29, width:64, height:64, borderRadius:32, borderWidth:2.5, borderColor:G, backgroundColor:W, shadowColor:G, shadowOffset:{width:0,height:4}, shadowOpacity:0.22, shadowRadius:10, elevation:12},

  overlay:      {flex:1, backgroundColor:'rgba(0,0,0,0.55)', justifyContent:'flex-end'},
  sheet:        {position:'absolute', bottom:0, left:0, right:0, backgroundColor:W, borderTopLeftRadius:28, borderTopRightRadius:28, paddingTop:14, paddingHorizontal:18, maxHeight:'92%', shadowColor:'#000', shadowOffset:{width:0,height:-4}, shadowOpacity:0.12, shadowRadius:20, elevation:24},
  handle:       {width:36, height:4, backgroundColor:'#d1d8d1', borderRadius:2, alignSelf:'center', marginBottom:16},
  mHdr:         {flexDirection:'row', justifyContent:'space-between', alignItems:'flex-start', marginBottom:16},
  mTitle:       {fontSize:19, fontWeight:'900', color:G, letterSpacing:-0.3},
  closeBtn:     {width:32, height:32, borderRadius:16, backgroundColor:W, borderWidth:1.5, borderColor:GM, alignItems:'center', justifyContent:'center', shadowColor:'#000', shadowOffset:{width:0,height:1}, shadowOpacity:0.06, shadowRadius:3, elevation:1},

  eCard:        {backgroundColor:W, borderRadius:16, padding:14, marginBottom:8, borderWidth:1, borderColor:'#e8f0e8', shadowColor:'#000', shadowOffset:{width:0,height:1}, shadowOpacity:0.05, shadowRadius:4, elevation:1},
  eTitle:       {fontSize:14, fontWeight:'800', color:G, marginBottom:12},
  eRow:         {flexDirection:'row', alignItems:'center', justifyContent:'space-between', marginBottom:10},
  eLabel:       {fontSize:12, color:TM, flex:1},
  eInput:       {backgroundColor:'#f8fdf8', borderRadius:10, borderWidth:1.5, borderColor:GM, paddingHorizontal:12, paddingVertical:8, fontSize:14, fontWeight:'700', color:TD, minWidth:110, textAlign:'right'},
  eInputHL:     {borderColor:G, borderWidth:2, color:G, fontSize:16, backgroundColor:'#f0faf0'},
  eBtns:        {flexDirection:'row', gap:10, marginTop:12},
  saveBtn:      {flex:1, backgroundColor:G, borderRadius:12, paddingVertical:13, alignItems:'center', shadowColor:G, shadowOffset:{width:0,height:2}, shadowOpacity:0.25, shadowRadius:4, elevation:2},
  cancelBtn:    {flex:1, backgroundColor:'#f0faf0', borderRadius:12, paddingVertical:13, alignItems:'center', borderWidth:1.5, borderColor:GM},
  eName:        {fontSize:14, fontWeight:'800', color:TD},
  eDetail:      {fontSize:11, color:TM, marginTop:3, lineHeight:16},
  editBtn:      {width:36, height:36, borderRadius:12, backgroundColor:'#f0faf0', alignItems:'center', justifyContent:'center', borderWidth:1, borderColor:GM},
  delBtn:       {width:36, height:36, borderRadius:12, backgroundColor:'#fff0f0', alignItems:'center', justifyContent:'center', borderWidth:1, borderColor:'#ffcdd2'},

  sellPriceBlock: {backgroundColor:G, borderRadius:18, padding:18, marginBottom:14, shadowColor:G, shadowOffset:{width:0,height:3}, shadowOpacity:0.25, shadowRadius:6, elevation:3},
  sellPriceLbl:   {fontSize:9, color:'rgba(165,214,167,0.9)', letterSpacing:2.5, fontWeight:'700', marginBottom:4},
  sellPriceHint:  {fontSize:11, color:'rgba(165,214,167,0.85)', marginBottom:12, lineHeight:16},
  sellPriceInput: {backgroundColor:'rgba(255,255,255,0.18)', borderRadius:12, paddingHorizontal:16, paddingVertical:14, fontSize:32, fontWeight:'900', color:W, textAlign:'center'},

  addBtn:       {borderRadius:14, borderWidth:2, borderColor:G, borderStyle:'dashed', paddingVertical:18, paddingHorizontal:16, alignItems:'center', marginTop:4},
  addPinnedBtn: {marginHorizontal:0, marginTop:10, marginBottom:4, backgroundColor:G, borderRadius:14, paddingVertical:15, alignItems:'center', shadowColor:G, shadowOffset:{width:0,height:2}, shadowOpacity:0.25, shadowRadius:5, elevation:2},
  addPinnedBtnT:{fontSize:14, fontWeight:'900', color:W, letterSpacing:0.3},
  homeCard:     {backgroundColor:W, borderRadius:16, padding:16, marginBottom:12, borderWidth:1, borderColor:'#e8f0e8', shadowColor:'#000', shadowOffset:{width:0,height:1}, shadowOpacity:0.05, shadowRadius:4, elevation:1},
  homeCardT:    {fontSize:15, fontWeight:'800', color:G, marginBottom:8},
  homeCardL:    {fontSize:13, color:TM, marginBottom:4},
  jPH:          {backgroundColor:W, borderRadius:18, padding:30, alignItems:'center', borderWidth:1.5, borderColor:'#e2efe2', borderStyle:'dashed'},

  // ── dashboard ──────────────────────────────────────────────────────────────
  dashHdr:         {flexDirection:'row', alignItems:'center', justifyContent:'space-between', backgroundColor:W, borderRadius:20, padding:20, marginBottom:18, elevation:3, shadowColor:'#000', shadowOffset:{width:0,height:2}, shadowOpacity:0.07, shadowRadius:8},
  dashHdrLeft:     {flex:1},
  dashTitle:       {fontSize:22, fontWeight:'900', color:G, letterSpacing:-0.5},
  dashSub:         {fontSize:12, color:TL, marginTop:3, fontWeight:'500'},
  dashBadge:       {width:50, height:50, borderRadius:25, backgroundColor:'#f0faf0', alignItems:'center', justifyContent:'center', borderWidth:1.5, borderColor:'#d6eed6'},
  dashBadgeEmoji:  {fontSize:24},

  secBlock:        {marginBottom:8},
  secTitleRow:     {flexDirection:'row', alignItems:'center', gap:8},
  secAccent:       {width:3, height:15, borderRadius:2, backgroundColor:G},
  secTitleT:       {fontSize:10, fontWeight:'800', color:TM, letterSpacing:2},
  secCaption:      {fontSize:10, color:TL, marginTop:3, marginLeft:11},
  sectionTitle:    {fontSize:15, fontWeight:'800', color:TD, marginBottom:10},

  clockCard:       {backgroundColor:G, borderRadius:22, paddingHorizontal:22, paddingTop:20, paddingBottom:18, marginBottom:20, elevation:6, shadowColor:G, shadowOffset:{width:0,height:5}, shadowOpacity:0.32, shadowRadius:14},
  clockEvery:      {fontSize:11, color:'rgba(255,255,255,0.7)', fontWeight:'600', marginBottom:14, textAlign:'center', letterSpacing:0.5},
  clockRow:        {flexDirection:'row', alignItems:'center', justifyContent:'center', gap:4, marginBottom:14},
  clockColon:      {fontSize:28, fontWeight:'900', color:'rgba(255,255,255,0.45)', lineHeight:52, includeFontPadding:false},
  cdFooter:        {backgroundColor:'rgba(0,0,0,0.15)', borderRadius:12, paddingHorizontal:16, paddingVertical:9, alignItems:'center', marginTop:6},
  cdFooterT:       {fontSize:11, color:'rgba(255,255,255,0.85)', fontWeight:'700'},
  liveRow:         {flexDirection:'row', alignItems:'center', justifyContent:'center', gap:12, marginBottom:14, paddingVertical:8},
  livePulse:       {width:12, height:12, borderRadius:6, backgroundColor:W},
  liveText:        {fontSize:26, fontWeight:'900', color:W, letterSpacing:4},

  // ── dashboard stock teaser ─────────────────────────────────────────────────
  stockTeaser:     {flexDirection:'row', alignItems:'center', backgroundColor:W, borderRadius:18, borderWidth:1, borderColor:'#e2efe2', padding:18, marginBottom:6, elevation:2, shadowColor:'#000', shadowOffset:{width:0,height:2}, shadowOpacity:0.06, shadowRadius:6},
  stockTeaserL:    {flex:1, gap:6},
  stockTeaserChip: {flexDirection:'row', alignItems:'center', gap:5, backgroundColor:'#f0faf0', borderRadius:10, paddingHorizontal:9, paddingVertical:4, alignSelf:'flex-start', borderWidth:1, borderColor:'#d6eed6'},
  stockTeaserDot:  {width:7, height:7, borderRadius:4, backgroundColor:'#43a047'},
  stockTeaserChipT:{fontSize:9, fontWeight:'900', color:G, letterSpacing:1.5},
  stockTeaserTitle:{fontSize:15, fontWeight:'800', color:TD},
  stockTeaserSub:  {fontSize:10, color:TL},
  stockTeaserArrow:{fontSize:30},

  // ── stock boxes ────────────────────────────────────────────────────────────
  stockBox:        {backgroundColor:W, borderRadius:16, borderWidth:1.5, borderColor:'#e2efe2', padding:14, elevation:2, shadowColor:'#000', shadowOffset:{width:0,height:2}, shadowOpacity:0.05, shadowRadius:6},
  stockBoxHdr:     {flexDirection:'row', alignItems:'center', gap:8, marginBottom:10},
  stockBoxIcon:    {fontSize:22},
  stockBoxTitle:   {fontSize:14, fontWeight:'800', color:TD},
  stockBoxBody:    {minHeight:60},
  stockBoxCount:   {fontSize:26, fontWeight:'900', color:G, lineHeight:30},
  stockBoxLabel:   {fontSize:10, color:TL, marginTop:2},
  stockBoxEmpty:   {fontSize:12, color:TL, fontStyle:'italic', marginTop:12},
  stockChip:       {backgroundColor:'#f0faf0', borderRadius:8, paddingHorizontal:8, paddingVertical:4, borderWidth:1, borderColor:'#d6eed6'},
  stockChipT:      {fontSize:9, fontWeight:'700', color:G},

  // ── webview stocks screen ─────────────────────────────────────────────────
  wvScreen:        {flex:1, backgroundColor:'#f5faf5'},
  wvHdr:           {flexDirection:'row', alignItems:'center', justifyContent:'space-between', paddingHorizontal:14, paddingVertical:11, backgroundColor:W, shadowColor:'#000', shadowOffset:{width:0,height:1}, shadowOpacity:0.06, shadowRadius:4, elevation:3, gap:8},
  wvHdrL:          {flexDirection:'row', alignItems:'center', gap:8, flex:1},
  wvBackBtn:       {backgroundColor:'#f0faf0', borderRadius:10, paddingHorizontal:12, paddingVertical:7, borderWidth:1, borderColor:'#d6eed6'},
  wvBackBtnT:      {fontSize:12, fontWeight:'800', color:G},
  wvLiveChip:      {flexDirection:'row', alignItems:'center', gap:5, backgroundColor:'#f0faf0', borderRadius:10, paddingHorizontal:9, paddingVertical:4, borderWidth:1, borderColor:'#d6eed6'},
  wvLiveDot:       {width:7, height:7, borderRadius:4, backgroundColor:'#43a047'},
  wvLiveT:         {fontSize:9, fontWeight:'900', color:G, letterSpacing:1.5},
  wvTitle:         {fontSize:15, fontWeight:'800', color:TD},
  wvSub:           {fontSize:10, color:TL, marginTop:1},
  wvExtBtn:        {backgroundColor:G, borderRadius:10, paddingHorizontal:12, paddingVertical:7, shadowColor:G, shadowOffset:{width:0,height:1}, shadowOpacity:0.2, shadowRadius:3, elevation:1},
  wvExtBtnT:       {fontSize:11, fontWeight:'800', color:W},
  wvLoading:       {position:'absolute' as any, top:0, left:0, right:0, bottom:0, alignItems:'center', justifyContent:'center', backgroundColor:'#f5faf5', gap:12},
  wvLoadingT:      {fontSize:13, color:TM, fontWeight:'600'},
  wvError:         {flex:1, alignItems:'center', justifyContent:'center', padding:30, backgroundColor:'#f5faf5', gap:6},
  wvErrorT:        {fontSize:15, fontWeight:'800', color:TD},
  wvErrorSub:      {fontSize:12, color:TL, marginBottom:14},
  wvRetryBtn:      {backgroundColor:G, borderRadius:12, paddingHorizontal:24, paddingVertical:12},
  wvRetryT:        {fontSize:13, fontWeight:'800', color:W},
  wvWebFallback:   {flex:1, alignItems:'center', justifyContent:'center', padding:32, gap:10},
  wvWebFallbackTitle:{fontSize:20, fontWeight:'900', color:TD},
  wvWebFallbackSub:{fontSize:13, color:TL, textAlign:'center', lineHeight:20, marginBottom:6},
  wvDiscordRow:    {flexDirection:'row', gap:10, marginTop:6, flexWrap:'wrap' as any, justifyContent:'center'},
  wvDiscordBtn:    {backgroundColor:'#f0faf0', borderRadius:10, paddingHorizontal:14, paddingVertical:9, borderWidth:1, borderColor:'#d6eed6'},
  wvDiscordBtnT:   {fontSize:11, fontWeight:'700', color:G},

  refCard:         {backgroundColor:W, borderRadius:16, borderWidth:1, borderColor:'#e8f0e8', overflow:'hidden', marginBottom:6, shadowColor:'#000', shadowOffset:{width:0,height:1}, shadowOpacity:0.04, shadowRadius:3, elevation:1},
  refRow:          {flexDirection:'row', alignItems:'center', paddingHorizontal:14, paddingVertical:12, borderBottomWidth:1, borderBottomColor:'#f0f7f0', gap:10},
  refRarDot:       {width:7, height:7, borderRadius:4, flexShrink:0},
  refEmoji:        {fontSize:17, width:26, textAlign:'center'},
  refName:         {fontSize:12, fontWeight:'700', color:TD, flex:1},
  refRarity:       {fontSize:10, fontWeight:'700', marginRight:4},
  refBase:         {fontSize:10, color:TL, fontWeight:'500'},

  ytInlineBox:     {borderRadius:18, overflow:'hidden', marginBottom:14, backgroundColor:'#000', borderWidth:1.5, borderColor:'#222', width: SW * 0.88, alignSelf:'center' as any},
  ytInlineWv:      {width: SW * 0.60, height: Math.round(SW * 0.60 * 9/16)},
  ytInlineLoader:  {flex:1, backgroundColor:'#000', alignItems:'center' as any, justifyContent:'center' as any},
  ytInlineClose:   {backgroundColor:'#111', paddingVertical:9, alignItems:'center' as any},
  ytInlineCloseT:  {color:'#bbb', fontSize:12, fontWeight:'700'},
  // search
  ytSearchRow:       {flexDirection:'row', gap:8, marginBottom:14},
  ytSearchInput:     {flex:1, backgroundColor:W, borderRadius:14, borderWidth:1.5, borderColor:'#e0eee0', paddingHorizontal:16, paddingVertical:11, fontSize:13, color:TD, shadowColor:'#000', shadowOffset:{width:0,height:1}, shadowOpacity:0.04, shadowRadius:3, elevation:1},
  ytSearchBtn:       {backgroundColor:G, borderRadius:14, width:48, alignItems:'center' as any, justifyContent:'center' as any, shadowColor:G, shadowOffset:{width:0,height:2}, shadowOpacity:0.25, shadowRadius:4, elevation:2},
  ytSearchBtnT:      {fontSize:20},
  // featured
  ytFeatCard:        {borderRadius:20, overflow:'hidden', marginBottom:14, backgroundColor:W, borderWidth:1, borderColor:'#e2efe2', shadowColor:'#000', shadowOffset:{width:0,height:2}, shadowOpacity:0.07, shadowRadius:8, elevation:3},
  ytFeatCardActive:  {borderColor:G, borderWidth:2},
  ytFeatBadge:       {position:'absolute' as any, top:12, left:12, zIndex:3, backgroundColor:G, borderRadius:10, paddingHorizontal:10, paddingVertical:4},
  ytFeatBadgeT:      {fontSize:11, fontWeight:'900', color:W, letterSpacing:0.5},
  ytFeatThumb:       {width:'100%' as any, height:200, backgroundColor:GM},
  ytFeatPlayBtn:     {position:'absolute' as any, top:70, alignSelf:'center' as any, width:56, height:56, borderRadius:28, backgroundColor:'rgba(0,0,0,0.55)', alignItems:'center' as any, justifyContent:'center' as any, zIndex:2},
  ytFeatInfo:        {padding:14},
  ytFeatTitle:       {fontSize:14, fontWeight:'900', color:TD, lineHeight:21, marginBottom:5},
  ytFeatChannel:     {fontSize:11, color:G, fontWeight:'700'},
  // list
  ytLoadBox:         {backgroundColor:W, borderRadius:16, borderWidth:1, borderColor:'#e8f0e8', padding:24, alignItems:'center' as any, flexDirection:'row', gap:12, marginBottom:8},
  ytLoadT:           {fontSize:13, color:TM},
  ytErrBox:          {backgroundColor:'#fff8f0', borderRadius:16, borderWidth:1.5, borderColor:'#ffe0b2', padding:16, marginBottom:8},
  ytErrT:            {fontSize:12, color:'#e65100', fontWeight:'700'},
  ytCard:            {flexDirection:'row', backgroundColor:W, borderRadius:18, borderWidth:1, borderColor:'#e8f0e8', marginBottom:10, overflow:'hidden', alignItems:'center' as any, shadowColor:'#000', shadowOffset:{width:0,height:1}, shadowOpacity:0.05, shadowRadius:4, elevation:1},
  ytCardActive:      {borderColor:G, borderWidth:2, backgroundColor:'#f5fcf5'},
  ytThumb:           {width:110, height:62, backgroundColor:GM, flexShrink:0},
  ytPlayOverlay:     {position:'absolute' as any, left:36, top:16, width:30, height:30, borderRadius:15, backgroundColor:'rgba(0,0,0,0.45)', alignItems:'center' as any, justifyContent:'center' as any},
  ytInfo:            {flex:1, padding:11, gap:4},
  ytTitle:           {fontSize:12, fontWeight:'800', color:TD, lineHeight:18},
  ytMeta:            {flexDirection:'row', justifyContent:'space-between', alignItems:'center', marginTop:2},
  ytChannel:         {fontSize:10, color:G, fontWeight:'700'},
  ytDate:            {fontSize:10, color:TL},
  ytArrow:           {fontSize:22, color:TL, paddingRight:12, fontWeight:'300'},

  // ── journal / data ────────────────────────────────────────────────────────────
  journalHdr:      {marginBottom:18},
  journalTitle:    {fontSize:23, fontWeight:'900', color:G, letterSpacing:-0.3},
  journalSub:      {fontSize:12, color:TL, marginTop:5},

  // menu grid
  jMenuGrid:       {flexDirection:'row', flexWrap:'wrap', gap:12, marginBottom:6},
  jMenuCard:       {width:(SW-28-12)/2, backgroundColor:W, borderRadius:20, borderWidth:1, borderColor:'#e2efe2', padding:16, alignItems:'flex-start', gap:8, shadowColor:'#000', shadowOffset:{width:0,height:2}, shadowOpacity:0.05, shadowRadius:6, elevation:2},
  jMenuCardFull:   {width:'100%' as any, flexDirection:'row', alignItems:'center', gap:12},
  jMenuIcon:       {width:52, height:52, borderRadius:16, alignItems:'center', justifyContent:'center'},
  jMenuCardTitle:  {fontSize:15, fontWeight:'900', color:TD},
  jMenuCardSub:    {fontSize:11, color:TM, lineHeight:17},
  jMenuBadge:      {borderRadius:10, paddingHorizontal:8, paddingVertical:3, marginTop:4},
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

  // ── Crop Profile Modal ──────────────────────────────────────────────────────
  cpSheet:         {maxHeight: SH * 0.88},
  cpHero:          {flexDirection:'row', alignItems:'center', padding:16, borderRadius:16, marginHorizontal:2, marginBottom:14},
  cpHeroImg:       {width:80, height:80, borderRadius:12, backgroundColor:'#f0faf0'},
  cpName:          {fontSize:20, fontWeight:'900', color:TD, letterSpacing:-0.3},
  cpBadge:         {flexDirection:'row', alignItems:'center', paddingHorizontal:8, paddingVertical:3, borderRadius:8, borderWidth:1},
  cpBadgeT:        {fontSize:10, fontWeight:'800'},
  cpStatsGrid:     {flexDirection:'row', flexWrap:'wrap', gap:8, paddingHorizontal:2, marginBottom:14},
  cpStat:          {backgroundColor:'#f8fdf8', borderRadius:12, paddingVertical:10, paddingHorizontal:14, borderWidth:1, borderColor:'#e2efe2', minWidth: (SW - 56) / 3, alignItems:'center'},
  cpStatVal:       {fontSize:13, fontWeight:'800', color:TD},
  cpStatLbl:       {fontSize:9, color:TL, marginTop:2, fontWeight:'600', textAlign:'center'},
  cpStratCard:     {backgroundColor:W, borderRadius:14, padding:14, borderWidth:1.5, borderColor:'#d4ead4', marginHorizontal:2, marginBottom:14, shadowColor:'#000', shadowOffset:{width:0,height:1}, shadowOpacity:0.04, shadowRadius:3, elevation:1},
  cpStratTitle:    {fontSize:13, fontWeight:'800', color:G, marginBottom:8},
  cpStratText:     {fontSize:12, color:TM, lineHeight:19},
  cpMutTitle:      {fontSize:12, fontWeight:'800', color:TD, marginBottom:8, letterSpacing:0.5, textTransform:'uppercase' as any},
  cpMutRow:        {flexDirection:'row', alignItems:'center', backgroundColor:W, borderRadius:12, padding:10, marginBottom:6, borderLeftWidth:4, borderLeftColor:G, borderWidth:1, borderColor:'#eef4ee', shadowColor:'#000', shadowOffset:{width:0,height:1}, shadowOpacity:0.03, shadowRadius:2, elevation:1},
  cpMutName:       {fontSize:13, fontWeight:'700', color:TD},
  cpMutVal:        {borderRadius:10, paddingHorizontal:10, paddingVertical:5, alignItems:'center'},
  cpMutValT:       {fontSize:11, fontWeight:'800'},
  cpTip:           {backgroundColor:'#f0faf0', borderRadius:12, padding:12, marginTop:6, marginHorizontal:2, alignItems:'center'},
  cpTipT:          {fontSize:11, color:G, fontWeight:'600'},
});

// ── Admin panel styles (dedicated stylesheet) ────────────────────────────
const ads = StyleSheet.create({
  // Header
  adHdr:          {flexDirection:'row', alignItems:'center', justifyContent:'space-between', backgroundColor:W, paddingHorizontal:18, paddingTop:16, paddingBottom:14, borderBottomWidth:1, borderBottomColor:'#eaefea', shadowColor:'#000', shadowOffset:{width:0,height:1}, shadowOpacity:0.05, shadowRadius:4, elevation:3},
  adHdrLeft:      {flex:1},
  adHdrTitle:     {fontSize:20, fontWeight:'900', color:TD, letterSpacing:-0.4},
  adHdrSub:       {fontSize:11, color:TL, marginTop:2, fontWeight:'500'},
  adHdrRight:     {flexDirection:'row', alignItems:'center', gap:8},
  adBackBtn:      {paddingVertical:6, paddingHorizontal:4},
  adBackBtnT:     {fontSize:15, color:G, fontWeight:'700'},
  adAddBtn:       {backgroundColor:G, borderRadius:10, paddingHorizontal:14, paddingVertical:7, shadowColor:G, shadowOffset:{width:0,height:2}, shadowOpacity:0.25, shadowRadius:4, elevation:2},
  adAddBtnT:      {color:W, fontWeight:'800', fontSize:13},
  adDelBtn:       {borderRadius:10, paddingHorizontal:12, paddingVertical:7, borderWidth:1.5, borderColor:'#e0e0e0', backgroundColor:W},
  adDelBtnActive: {borderColor:'#e5393566', backgroundColor:'#fff5f5'},
  adDelBtnT:      {fontSize:13, fontWeight:'700', color:TM},
  adCloseBtn:     {width:32, height:32, borderRadius:16, backgroundColor:'#f2f4f2', alignItems:'center', justifyContent:'center'},
  adCloseBtnT:    {fontSize:15, color:TM, fontWeight:'700'},
  // Delete banner
  adDeleteBanner: {flexDirection:'row', alignItems:'center', justifyContent:'space-between', backgroundColor:'#fff8e1', paddingHorizontal:16, paddingVertical:10, borderBottomWidth:1, borderBottomColor:'#ffe082'},
  adDeleteBannerT:{fontSize:12, color:'#795548', fontWeight:'600', flex:1},
  adDeleteConfirmBtn: {backgroundColor:WARN, borderRadius:8, paddingHorizontal:12, paddingVertical:6},
  adDeleteConfirmBtnT:{color:W, fontWeight:'800', fontSize:12},
  // Tab bar — mirrors main nav
  adTabBar:       {flexDirection:'row', backgroundColor:W, borderBottomWidth:1, borderBottomColor:'#e8ede8', paddingBottom:4, shadowColor:'#000', shadowOffset:{width:0,height:1}, shadowOpacity:0.04, shadowRadius:4, elevation:2},
  adTabItem:      {flex:1, alignItems:'center', paddingVertical:6, gap:2},
  adTabIconWrap:  {width:42, height:42, borderRadius:21, alignItems:'center', justifyContent:'center'},
  adTabIconWrapActive: {backgroundColor:'#f0faf0'},
  adTabLabel:     {fontSize:10, color:TL, fontWeight:'600'},
  adTabLabelActive:{color:G, fontWeight:'800'},
  adTabDot:       {position:'absolute', bottom:0, left:0, width:18, height:3, borderRadius:2, backgroundColor:G},
  // List group headers
  adGroupHeader:  {flexDirection:'row', alignItems:'center', gap:7, paddingHorizontal:4, paddingVertical:8, marginBottom:4},
  adGroupDot:     {width:8, height:8, borderRadius:4},
  adGroupLabel:   {fontSize:12, fontWeight:'800', letterSpacing:0.5, flex:1},
  adGroupCount:   {fontSize:11, color:TL, fontWeight:'600'},
  // List rows
  adRow:          {flexDirection:'row', alignItems:'center', gap:12, backgroundColor:W, borderRadius:14, padding:13, marginBottom:6, shadowColor:'#000', shadowOffset:{width:0,height:1}, shadowOpacity:0.05, shadowRadius:4, elevation:1},
  adRowSelected:  {backgroundColor:'#fff3e0', borderWidth:1.5, borderColor:'#e5393566'},
  adRowEmojiBg:   {width:46, height:46, borderRadius:12, alignItems:'center', justifyContent:'center'},
  adRowName:      {fontSize:14, fontWeight:'800', color:TD},
  adRowDesc:      {fontSize:11, color:TM, marginTop:2},
  adRowPrice:     {fontSize:13, fontWeight:'800', color:G},
  adRowPriceSub:  {fontSize:10, color:TL},
  adRarPill:      {paddingHorizontal:8, paddingVertical:2, borderRadius:6},
  adRarPillT:     {fontSize:10, fontWeight:'700'},
  adTbaPill:      {paddingHorizontal:6, paddingVertical:2, borderRadius:6, backgroundColor:'#fff3e0'},
  adTbaPillT:     {fontSize:9, fontWeight:'800', color:'#e65100'},
  adBuiltInBadge: {paddingHorizontal:8, paddingVertical:3, borderRadius:7, backgroundColor:'#f5f5f5', borderWidth:1, borderColor:'#e0e0e0'},
  adBuiltInBadgeT:{fontSize:9, color:'#757575', fontWeight:'700'},
  adChevron:      {fontSize:18, color:'#c8d8c8'},
  adCheckCircle:  {width:24, height:24, borderRadius:12, borderWidth:2, borderColor:'#bdbdbd', alignItems:'center', justifyContent:'center'},
  adCheckCircleOn:{backgroundColor:WARN, borderColor:WARN},
  // Forms
  adFormHeader:   {marginBottom:16},
  adFormTitle:    {fontSize:20, fontWeight:'900', color:TD, letterSpacing:-0.3},
  adFormSub:      {fontSize:12, color:TL, marginTop:3},
  adFormCard:     {backgroundColor:W, borderRadius:16, padding:16, marginBottom:14, shadowColor:'#000', shadowOffset:{width:0,height:1}, shadowOpacity:0.06, shadowRadius:6, elevation:2},
  adFieldRow:     {marginBottom:14},
  adFieldLabel:   {fontSize:11, fontWeight:'700', color:TM, marginBottom:6, letterSpacing:0.3, textTransform:'uppercase' as any},
  adFieldInput:   {backgroundColor:'#f6f9f6', borderRadius:10, borderWidth:1.5, borderColor:'#e2ece2', paddingHorizontal:14, paddingVertical:11, fontSize:14, color:TD, fontWeight:'600'},
  adPill:         {paddingHorizontal:14, paddingVertical:7, borderRadius:10, borderWidth:1.5, borderColor:'#d9e8d9', backgroundColor:'#f4faf4'},
  adPillT:        {fontSize:12, fontWeight:'700', color:TM},
  adSaveBtn:      {backgroundColor:G, borderRadius:14, paddingVertical:15, alignItems:'center', shadowColor:G, shadowOffset:{width:0,height:3}, shadowOpacity:0.28, shadowRadius:6, elevation:3},
  adSaveBtnT:     {color:W, fontWeight:'900', fontSize:15, letterSpacing:0.2},
  // Bottom bar
  adBottomBar:    {borderTopWidth:1, borderTopColor:'#eaeaea', backgroundColor:W, paddingVertical:12, paddingHorizontal:20},
  adLogoutBtn:    {borderRadius:12, paddingVertical:12, alignItems:'center', borderWidth:1.5, borderColor:'#ffcdd2', backgroundColor:'#fff5f5'},
  adLogoutBtnT:   {color:WARN, fontWeight:'800', fontSize:13},
  // Edit sheet (slide-up)
  adEditSheet:    {backgroundColor:W, borderTopLeftRadius:24, borderTopRightRadius:24, paddingTop:10, shadowColor:'#000', shadowOffset:{width:0,height:-4}, shadowOpacity:0.1, shadowRadius:16, elevation:20},
  adEditSheetHandle:{width:40, height:4, backgroundColor:'#d0dbd0', borderRadius:2, alignSelf:'center', marginBottom:12},
  adEditSheetHdr: {flexDirection:'row', justifyContent:'space-between', alignItems:'center', paddingHorizontal:20, paddingBottom:14, borderBottomWidth:1, borderBottomColor:'#eaefea'},
  adEditSheetTitle:{fontSize:18, fontWeight:'900', color:TD},
  adEditSheetSub: {fontSize:12, color:TM, marginTop:2},
  // Confirm delete
  adConfirmSheet: {backgroundColor:W, borderRadius:24, padding:28, alignItems:'center', shadowColor:'#000', shadowOffset:{width:0,height:8}, shadowOpacity:0.16, shadowRadius:24, elevation:16},
  adConfirmIcon:  {width:68, height:68, borderRadius:34, alignItems:'center', justifyContent:'center', marginBottom:16},
  adConfirmTitle: {fontSize:18, fontWeight:'900', color:TD, textAlign:'center'},
  adConfirmSub:   {fontSize:13, color:TM, textAlign:'center', marginTop:8, lineHeight:19},
  adConfirmCancel:{flex:1, borderRadius:12, paddingVertical:13, alignItems:'center', backgroundColor:'#f0f4f0', borderWidth:1.5, borderColor:'#dce8dc'},
  adConfirmCancelT:{fontSize:14, fontWeight:'700', color:TD},
  adConfirmDel:   {flex:1, borderRadius:12, paddingVertical:13, alignItems:'center', backgroundColor:WARN, shadowColor:WARN, shadowOffset:{width:0,height:2}, shadowOpacity:0.3, shadowRadius:4, elevation:2},
  adConfirmDelT:  {fontSize:14, fontWeight:'900', color:W},
});

