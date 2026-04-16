/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  ShoppingBag, 
  Settings, 
  User, 
  Plus, 
  Search, 
  Globe, 
  ArrowRight,
  Zap,
  Shield,
  CreditCard,
  LogOut,
  ChevronRight,
  TrendingUp,
  Box
} from 'lucide-react';
import { signInWithPopup, GoogleAuthProvider, onAuthStateChanged, signOut, User as FirebaseUser } from 'firebase/auth';
import { 
  collection, 
  onSnapshot, 
  query, 
  orderBy, 
  addDoc, 
  serverTimestamp
} from 'firebase/firestore';
import { db, auth } from './lib/firebase';
import { optimizeListing } from './lib/gemini';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

// Helper for tailwind classes
function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// --- Components ---

const Navbar = ({ user, onViewChange, currentView }: { user: FirebaseUser | null, onViewChange: (v: string) => void, currentView: string }) => (
  <nav className="fixed top-0 w-full z-50 bg-black/80 backdrop-blur-md border-b border-white/10 px-8 py-4 flex items-center justify-between">
    <div 
      className="flex items-center gap-2 cursor-pointer group"
      onClick={() => onViewChange('marketplace')}
    >
      <div className="w-8 h-8 bg-white flex items-center justify-center rounded-sm rotate-45 group-hover:rotate-12 transition-transform duration-500">
        <Box className="w-5 h-5 text-black -rotate-45" />
      </div>
      <span className="font-['Playfair_Display'] text-2xl tracking-tighter text-white">D-WEB Nexus</span>
    </div>

    <div className="flex items-center gap-8">
      <button 
        onClick={() => onViewChange('marketplace')}
        className={cn(
          "text-xs uppercase tracking-[0.2em] transition-colors",
          currentView === 'marketplace' ? "text-white" : "text-white/40 hover:text-white"
        )}
      >
        Marketplace
      </button>
      <button 
        onClick={() => onViewChange('dweb')}
        className={cn(
          "text-xs uppercase tracking-[0.2em] transition-colors",
          currentView === 'dweb' ? "text-white" : "text-white/40 hover:text-white"
        )}
      >
        D-WEB Portal
      </button>
      
      {user ? (
        <div className="flex items-center gap-4 border-l border-white/10 pl-8">
          <button 
            onClick={() => onViewChange('profile')}
            className="flex items-center gap-2 text-white/60 hover:text-white transition-colors"
          >
            <User className="w-4 h-4" />
            <span className="text-[10px] uppercase tracking-widest">{user.displayName}</span>
          </button>
          <button onClick={() => signOut(auth)} className="text-white/40 hover:text-white">
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <button 
          onClick={() => signInWithPopup(auth, new GoogleAuthProvider())}
          className="px-6 py-2 border border-white/20 rounded-full text-[10px] uppercase tracking-widest hover:bg-white hover:text-black transition-all"
        >
          Connect Identity
        </button>
      )}
    </div>
  </nav>
);

const ListingCard = ({ listing, onBuy }: { listing: any, onBuy: (l: any) => void }) => (
  <motion.div 
    layout
    initial={{ opacity: 0, y: 20 }}
    animate={{ opacity: 1, y: 0 }}
    className="group relative bg-white/[0.03] border border-white/5 rounded-2xl overflow-hidden hover:border-white/20 transition-all duration-500"
  >
    <div className="aspect-[16/10] overflow-hidden relative">
      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent z-10" />
      <img 
        src={`https://picsum.photos/seed/${listing.title}/800/500`} 
        alt={listing.title}
        referrerPolicy="no-referrer"
        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700 opacity-60 group-hover:opacity-100"
      />
      <div className="absolute bottom-4 left-4 z-20">
        <span className="text-[10px] uppercase tracking-[0.2em] text-white/60 mb-1 block">{listing.category}</span>
        <h3 className="font-['Playfair_Display'] text-xl text-white">{listing.title}</h3>
      </div>
    </div>
    
    <div className="p-6">
      <p className="text-sm text-white/40 line-clamp-2 h-10 mb-6">{listing.description}</p>
      <div className="flex items-center justify-between">
        <span className="text-lg font-mono text-white tracking-tighter">${listing.price}</span>
        <button 
          onClick={() => onBuy(listing)}
          className="flex items-center gap-2 px-4 py-2 bg-white text-black rounded-full text-[11px] font-bold uppercase tracking-widest hover:scale-105 transition-transform"
        >
          Acquire <ArrowRight className="w-3 h-3" />
        </button>
      </div>
    </div>
    
    {listing.isDWeb && (
      <div className="absolute top-4 right-4 z-20 bg-white/10 backdrop-blur-md px-2 py-1 rounded text-[8px] uppercase tracking-widest text-white border border-white/20">
        D-WEB EXCLUSIVE
      </div>
    )}
  </motion.div>
);

// --- Content ---

export default function App() {
  const [view, setView] = useState('marketplace');
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [listings, setListings] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoading(false);
    });
    return unsub;
  }, []);

  useEffect(() => {
    const q = query(collection(db, 'listings'), orderBy('createdAt', 'desc'));
    const unsub = onSnapshot(q, (snapshot) => {
      setListings(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    }, (error) => {
      console.error("Firestore Listen Error:", error);
    });
    return unsub;
  }, []);

  const handleBuy = async (listing: any) => {
    if (!user) {
      alert("Please connect your identity first.");
      return;
    }
    
    try {
      const response = await fetch('/api/create-checkout-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          price: listing.price,
          listingTitle: listing.title
        }),
      });
      const session = await response.json();
      if (session.id) {
        alert(`Checkout session created: ${session.id}\n(Redirect to Stripe would happen here)`);
      }
    } catch (error) {
      console.error("Checkout error:", error);
    }
  };

  const filteredListings = listings.filter(l => 
    l.title.toLowerCase().includes(search.toLowerCase()) ||
    l.description.toLowerCase().includes(search.toLowerCase())
  );

  if (loading) return null;

  return (
    <div className="min-h-screen bg-black text-white selection:bg-white selection:text-black">
      <Navbar user={user} onViewChange={setView} currentView={view} />

      <main className="pt-24 pb-20 px-8">
        <AnimatePresence mode="wait">
          {view === 'marketplace' && (
            <motion.div 
              key="marketplace"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="max-w-7xl mx-auto"
            >
              <div className="mb-20 text-center">
                <motion.h1 
                  initial={{ y: 30, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  className="text-[12vw] leading-[0.85] font-['Playfair_Display'] italic font-black tracking-tighter mb-8 bg-gradient-to-b from-white to-white/40 bg-clip-text text-transparent"
                >
                  Nexus Marketplace
                </motion.h1>
                <div className="flex items-center justify-center gap-4 max-w-xl mx-auto px-4 py-2 rounded-full border border-white/10 bg-white/[0.03]">
                  <Search className="w-5 h-5 text-white/40" />
                  <input 
                    type="text" 
                    placeholder="Search digital assets..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="bg-transparent border-none outline-none text-sm w-full placeholder:text-white/20"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                {filteredListings.map(listing => (
                  <ListingCard key={listing.id} listing={listing} onBuy={handleBuy} />
                ))}
                
                {filteredListings.length === 0 && (
                  <div className="col-span-full py-40 text-center border border-dashed border-white/10 rounded-3xl">
                    <p className="text-white/20 uppercase tracking-[0.3em] text-xs">Awaiting primary data upload</p>
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {view === 'dweb' && (
            <motion.div 
              key="dweb"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="max-w-7xl mx-auto"
            >
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
                <div className="lg:col-span-4 border-r border-white/10 pr-12">
                  <span className="text-[10vw] font-['Anton'] leading-none text-white block mb-4">01</span>
                  <h2 className="text-4xl font-light mb-8 uppercase tracking-widest ring-offset-4 underline decoration-white/10">D-WEB <br/>Distinct</h2>
                  <p className="text-sm text-white/40 leading-relaxed mb-12">
                    The D-WEB Nexus is a decentralized repository for elite digital workflows. 
                    Every asset here is scoured by our AI Nexus layer every 4 minutes to ensure 
                    top-tier performance and availability.
                  </p>
                  
                  <div className="space-y-4">
                    <div className="p-6 border border-white/20 rounded-xl bg-gradient-to-br from-white/5 to-transparent">
                      <Zap className="w-6 h-6 mb-4 text-white" />
                      <h4 className="text-xs uppercase tracking-widest font-bold mb-2">Instant Liquidity</h4>
                      <p className="text-[10px] text-white/40">Real-time Stripe settlement engine.</p>
                    </div>
                    <div className="p-6 border border-white/20 rounded-xl bg-gradient-to-br from-white/5 to-transparent">
                      <Shield className="w-6 h-6 mb-4 text-white" />
                      <h4 className="text-xs uppercase tracking-widest font-bold mb-2">Nexus Security</h4>
                      <p className="text-[10px] text-white/40">AI-verified smart asset vetting.</p>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-8 flex flex-col gap-12">
                  <div className="aspect-[21/9] bg-white/[0.02] rounded-3xl border border-white/10 p-12 flex items-center justify-between relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-96 h-96 bg-white/5 blur-[120px] rounded-full -translate-y-1/2 translate-x-1/2" />
                    <div className="z-10">
                      <h3 className="text-6xl font-['Playfair_Display'] italic mb-4">Exclusive <br/>Workflows</h3>
                      <button 
                        onClick={() => setView('marketplace')}
                        className="bg-white text-black px-8 py-3 rounded-full text-xs font-bold uppercase tracking-widest hover:scale-105 transition-transform"
                      >
                        Enter Marketplace
                      </button>
                    </div>
                    <div className="z-10 text-right">
                      <p className="text-[80px] font-mono leading-none tracking-tighter text-white/10">3.0</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-8">
                     <div className="aspect-square bg-white/[0.02] p-8 border border-white/10 rounded-3xl flex flex-col justify-between group cursor-pointer hover:bg-white/5 transition-colors">
                        <TrendingUp className="w-8 h-8 opacity-40 group-hover:opacity-100 transition-opacity" />
                        <div>
                          <p className="text-4xl font-mono mb-2">94%</p>
                          <p className="text-[10px] uppercase tracking-widest text-white/40">SEO Performance Jump</p>
                        </div>
                     </div>
                     <div className="aspect-square bg-white/[0.02] p-8 border border-white/10 rounded-3xl flex flex-col justify-between group cursor-pointer hover:bg-white/5 transition-colors">
                        <Globe className="w-8 h-8 opacity-40 group-hover:opacity-100 transition-opacity" />
                        <div>
                          <p className="text-4xl font-mono mb-2">Elite</p>
                          <p className="text-[10px] uppercase tracking-widest text-white/40">Global Access Nodes</p>
                        </div>
                     </div>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {view === 'profile' && user && (
            <motion.div 
              key="profile"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="max-w-2xl mx-auto"
            >
              <div className="bg-white/[0.03] border border-white/10 p-12 rounded-3xl">
                <div className="flex items-center gap-6 mb-12">
                  <img src={user.photoURL || ''} className="w-20 h-20 rounded-full border-2 border-white/20" alt="avatar" />
                  <div>
                    <h2 className="text-3xl font-['Playfair_Display']">{user.displayName}</h2>
                    <p className="text-white/40 text-sm">{user.email}</p>
                  </div>
                </div>

                <div className="space-y-8">
                  <div className="flex items-center justify-between p-6 border border-white/10 rounded-2xl">
                    <div className="flex items-center gap-4">
                      <CreditCard className="w-6 h-6 text-white/60" />
                      <div>
                        <p className="text-xs uppercase tracking-widest font-bold">Stripe Payouts</p>
                        <p className="text-[10px] text-white/40">Connect your card to receive funds.</p>
                      </div>
                    </div>
                    <button className="px-6 py-2 bg-white text-black text-[10px] font-bold uppercase tracking-widest rounded-full">
                      Link Account
                    </button>
                  </div>

                  <div>
                    <h3 className="text-xs uppercase tracking-[0.3em] font-bold mb-6 text-white/40">Create New Listing</h3>
                    <ListingForm onCreated={() => setView('marketplace')} />
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <footer className="fixed bottom-0 w-full bg-black border-t border-white/10 px-8 py-2 overflow-hidden">
        <div className="flex items-center gap-12 whitespace-nowrap animate-pulse">
           <span className="text-[8px] uppercase tracking-[0.4em] text-white/20">
              AI NEXUS SCOURGE IN PROGRESS : OPTIMIZING SEO NODES : NEXT PULSE IN 4 MINUTES : TRANSACTION SECURED BY D-WEB ENCRYPTION
            </span>
            <span className="text-[8px] uppercase tracking-[0.4em] text-white/20">
              AI NEXUS SCOURGE IN PROGRESS : OPTIMIZING SEO NODES : NEXT PULSE IN 4 MINUTES : TRANSACTION SECURED BY D-WEB ENCRYPTION
            </span>
        </div>
      </footer>
    </div>
  );
}

const ListingForm = ({ onCreated }: { onCreated: () => void }) => {
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    price: '',
    category: 'Workflow'
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth.currentUser) return;
    setLoading(true);

    try {
      const optimization = await optimizeListing(formData.title, formData.description);
      
      await addDoc(collection(db, 'listings'), {
        ...formData,
        price: parseFloat(formData.price),
        sellerId: auth.currentUser.uid,
        createdAt: serverTimestamp(),
        seoOptimization: optimization?.seoDescription || '',
        isDWeb: Math.random() > 0.7 
      });

      onCreated();
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <input 
        required
        placeholder="Listing Title"
        className="w-full bg-transparent border-b border-white/20 py-2 focus:border-white transition-colors outline-none text-sm"
        value={formData.title}
        onChange={e => setFormData({...formData, title: e.target.value})}
      />
      <textarea 
        required
        placeholder="Detailed Description"
        rows={3}
        className="w-full bg-transparent border-b border-white/20 py-2 focus:border-white transition-colors outline-none text-sm resize-none"
        value={formData.description}
        onChange={e => setFormData({...formData, description: e.target.value})}
      />
      <div className="grid grid-cols-2 gap-4">
        <input 
          required
          type="number"
          placeholder="Price (USD)"
          className="bg-transparent border-b border-white/20 py-2 focus:border-white transition-colors outline-none text-sm"
          value={formData.price}
          onChange={e => setFormData({...formData, price: e.target.value})}
        />
        <select 
          className="bg-transparent border-b border-white/20 py-2 focus:border-white transition-colors outline-none text-sm"
          value={formData.category}
          onChange={e => setFormData({...formData, category: e.target.value})}
        >
          <option value="Workflow" className="bg-black">Workflow</option>
          <option value="Script" className="bg-black">Script</option>
          <option value="Design" className="bg-black">Design</option>
          <option value="Nexus Core" className="bg-black">Nexus Core</option>
        </select>
      </div>
      <button 
        disabled={loading}
        className="w-full py-4 mt-4 bg-white text-black text-[10px] font-bold uppercase tracking-widest rounded-full hover:scale-[1.02] transition-transform disabled:opacity-50"
      >
        {loading ? 'Optimizing with AI...' : 'Deploy to Nexus'}
      </button>
    </form>
  )
}
