import { useState, useEffect, useRef } from "react";
import { Search, Bell, ChevronDown, Menu, X, ShieldCheck, Sparkles, LogIn, UserPlus, LogOut, Settings, User, Crown, Calendar } from "lucide-react";
import { useAuth } from "../context/AuthContext";

interface NavbarProps {
  onSearch: (query: string) => void;
  searchQuery: string;
  onAdminClick: () => void;
  onSettingsClick: () => void;
  onProfileClick: () => void;
  activePage: string;
  onPageChange: (page: string) => void;
  onLoginClick: () => void;
  onRegisterClick: () => void;
  serverOnline?: boolean;
}

const NAV_ITEMS = [
  { label: "Ana Sayfa", key: "home" },
  { label: "Diziler", key: "series" },
  { label: "Filmler", key: "movies" },
  { label: "Yeni & Popüler", key: "new" },
  { label: "Listem", key: "watchlist" },
];

export function Navbar({ onSearch, searchQuery, onAdminClick, onSettingsClick, onProfileClick, activePage, onPageChange, onLoginClick, onRegisterClick, serverOnline }: NavbarProps) {
  const { user, isAdmin, isVip, isLoggedIn, logout } = useAuth();
  const [scrolled, setScrolled] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const handlePageClick = (key: string) => {
    onPageChange(key);
    setMenuOpen(false);
    onSearch("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleLogout = () => {
    logout();
    setProfileOpen(false);
  };

  return (
    <nav className={`fixed top-0 left-0 right-0 z-50 transition-all duration-500 ${scrolled ? "glass-dark shadow-2xl" : "bg-gradient-to-b from-black/70 to-transparent"}`}>
      {scrolled && <div className="absolute top-0 left-0 right-0 h-[1px] gradient-border opacity-60" />}

      <div className="max-w-screen-2xl mx-auto px-4 md:px-10 py-3.5 flex items-center justify-between gap-4">
        {/* Logo + Nav */}
        <div className="flex items-center gap-8 flex-shrink-0">
          <div className="flex items-center gap-2 group cursor-pointer" onClick={() => handlePageClick("home")}>
            <div className="w-8 h-8 rounded-lg gradient-border flex items-center justify-center p-[1px]">
              <div className="w-full h-full bg-black rounded-[6px] flex items-center justify-center">
                <Sparkles size={14} className="text-purple-400" />
              </div>
            </div>
            <span className="font-black text-2xl tracking-tight select-none">
              <span className="gradient-text">Stream</span>
              <span className="text-white">Flix</span>
            </span>
          </div>

          {/* Desktop Nav */}
          <div className="hidden lg:flex items-center gap-1">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.key}
                onClick={() => handlePageClick(item.key)}
                className={`px-3 py-2 rounded-lg text-sm font-medium transition-all duration-200 ${
                  activePage === item.key
                    ? "text-white bg-white/10 border border-purple-500/40 shadow-[0_0_12px_rgba(124,58,237,0.2)]"
                    : "text-gray-400 hover:text-white hover:bg-white/5"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Mobile Browse */}
          <div className="lg:hidden flex items-center gap-1 text-sm font-medium text-gray-300 cursor-pointer" onClick={() => setMenuOpen(!menuOpen)}>
            <span>Göz At</span>
            <ChevronDown size={14} className={`transition-transform ${menuOpen ? "rotate-180" : ""}`} />
          </div>
        </div>

        {/* Right Side */}
        <div className="flex items-center gap-2 md:gap-2.5">
          {/* Search */}
          <div className="flex items-center">
            {searchOpen ? (
              <div className="flex items-center glass rounded-xl px-3 py-2 gap-2 border border-purple-500/30">
                <Search size={15} className="text-purple-400 flex-shrink-0" />
                <input
                  autoFocus
                  type="text"
                  placeholder="Film, dizi ara..."
                  value={searchQuery}
                  onChange={(e) => onSearch(e.target.value)}
                  className="bg-transparent outline-none text-white text-sm w-32 md:w-44 placeholder-gray-600"
                />
                <button onClick={() => { setSearchOpen(false); onSearch(""); }} className="text-gray-500 hover:text-white transition-colors">
                  <X size={13} />
                </button>
              </div>
            ) : (
              <button onClick={() => setSearchOpen(true)} className="w-9 h-9 flex items-center justify-center rounded-xl text-gray-400 hover:text-white hover:bg-white/8 transition-all">
                <Search size={18} />
              </button>
            )}
          </div>

          {/* Bildirim */}
          <button className="hidden md:flex w-9 h-9 items-center justify-center rounded-xl text-gray-400 hover:text-white hover:bg-white/8 transition-all relative">
            <Bell size={18} />
            <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-purple-500 rounded-full border border-black" />
          </button>

          {/* Sunucu Durumu */}
          <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border"
            style={{
              background: serverOnline ? "rgba(34,197,94,0.1)" : "rgba(239,68,68,0.1)",
              borderColor: serverOnline ? "rgba(34,197,94,0.3)" : "rgba(239,68,68,0.3)",
              color: serverOnline ? "rgb(134,239,172)" : "rgb(252,165,165)",
            }}
          >
            <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: serverOnline ? "rgb(34,197,94)" : "rgb(239,68,68)" }} />
            <span>{serverOnline ? "Sunucu" : "Çevrimdışı"}</span>
          </div>

          {/* Giriş yapılmamışsa */}
          {!isLoggedIn && (
            <>
              <button
                onClick={onLoginClick}
                className="hidden sm:flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold glass border border-white/10 text-gray-300 hover:text-white hover:border-white/20 transition-all"
              >
                <LogIn size={14} />
                Giriş Yap
              </button>
              <button
                onClick={onRegisterClick}
                className="hidden sm:flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r from-purple-600 to-violet-600 hover:from-purple-500 hover:to-violet-500 text-white transition-all shadow-[0_0_15px_rgba(124,58,237,0.3)]"
              >
                <UserPlus size={14} />
                Üye Ol
              </button>
            </>
          )}

          {/* Profil (giriş yapıldıysa) */}
          {isLoggedIn && (
            <div className="relative" ref={profileRef}>
              <button
                onClick={() => setProfileOpen(!profileOpen)}
                className="flex items-center gap-2 cursor-pointer group"
              >
                <div className="relative">
                  <div className="w-9 h-9 rounded-xl overflow-hidden border-2 border-purple-500/50 group-hover:border-purple-400 transition-all">
                    <div className="w-full h-full bg-gradient-to-br from-purple-600 to-pink-600 flex items-center justify-center text-white font-bold text-sm">
                      {user?.username?.[0]?.toUpperCase() || "U"}
                    </div>
                  </div>
                  <div className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-green-500 rounded-full border-2 border-black" />
                </div>
                <div className="hidden md:block text-left">
                  <p className="text-white text-xs font-semibold leading-none">{user?.username}</p>
                    <p className="text-gray-500 text-[10px] mt-0.5 flex items-center gap-1">
                    {user?.role === "admin" ? (
                      <><ShieldCheck size={9} className="text-purple-400" /> Admin</>
                    ) : isVip ? (
                      <><Crown size={9} className="text-yellow-400" /> VIP Üye</>
                    ) : "Üye"}
                  </p>
                </div>
                <ChevronDown size={14} className="text-gray-500 hidden md:block group-hover:text-white transition-colors" />
              </button>

              {/* Profil Dropdown */}
              {profileOpen && (
                <div className="absolute right-0 top-12 w-56 glass-dark rounded-2xl border border-white/10 shadow-2xl overflow-hidden z-50">
                  <div className="px-4 py-3.5 border-b border-white/8">
                    <p className="text-white font-semibold text-sm">{user?.username}</p>
                    <p className="text-gray-500 text-xs">{user?.email}</p>
                    {user?.role === "admin" && (
                      <span className="inline-flex items-center gap-1 mt-1.5 text-[10px] font-bold px-2 py-0.5 rounded-lg bg-purple-500/15 border border-purple-500/20 text-purple-300">
                        <ShieldCheck size={9} /> Admin
                      </span>
                    )}
                    {isVip && user?.role !== "admin" && (
                      <span className="inline-flex items-center gap-1 mt-1.5 text-[10px] font-bold px-2 py-0.5 rounded-lg bg-yellow-500/15 border border-yellow-500/20 text-yellow-300">
                        <Crown size={9} /> VIP Üye
                      </span>
                    )}
                  </div>
                  <div className="p-2 space-y-0.5">
                    {isAdmin && (
                      <>
                        <button
                          onClick={() => { setProfileOpen(false); onAdminClick(); }}
                          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-gray-300 hover:text-white hover:bg-purple-500/10 transition-all text-left"
                        >
                          <ShieldCheck size={15} className="text-purple-400" />
                          Admin Paneli
                        </button>
                        <button
                          onClick={() => { setProfileOpen(false); onSettingsClick(); }}
                          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-gray-300 hover:text-white hover:bg-white/5 transition-all text-left"
                        >
                          <Settings size={15} className="text-gray-400" />
                          Sistem Ayarları
                        </button>
                      </>
                    )}
                    {/* VIP Süre Göstergesi */}
                    {isVip && user?.role !== "admin" && user?.vipExpiry && (() => {
                      const daysLeft = Math.max(0, Math.ceil((new Date(user.vipExpiry!).getTime() - Date.now()) / (1000*60*60*24)));
                      return (
                        <div className="mx-2 mb-1 px-3 py-2 rounded-xl border flex items-center gap-2"
                          style={{ background: "rgba(234,179,8,0.06)", borderColor: "rgba(234,179,8,0.2)" }}>
                          <Crown size={12} className="text-yellow-400 flex-shrink-0" />
                          <div className="flex-1 min-w-0">
                            <p className="text-yellow-300 text-[10px] font-semibold">VIP Aktif</p>
                            <p className="text-yellow-600 text-[9px] flex items-center gap-1 mt-0.5">
                              <Calendar size={8} />
                              {daysLeft > 0 ? `${daysLeft} gün kaldı` : "Bugün bitiyor!"}
                            </p>
                          </div>
                          <span className={`text-sm font-black ${daysLeft <= 3 ? "text-red-400" : "text-yellow-300"}`}>{daysLeft}</span>
                        </div>
                      );
                    })()}
                    {isVip && user?.role !== "admin" && !user?.vipExpiry && (
                      <div className="mx-2 mb-1 px-3 py-2 rounded-xl border flex items-center gap-2"
                        style={{ background: "rgba(234,179,8,0.06)", borderColor: "rgba(234,179,8,0.2)" }}>
                        <Crown size={12} className="text-yellow-400" />
                        <div>
                          <p className="text-yellow-300 text-[10px] font-semibold">VIP Aktif — Süresiz</p>
                        </div>
                      </div>
                    )}
                    <button
                      onClick={() => { setProfileOpen(false); onProfileClick(); }}
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-gray-300 hover:text-white hover:bg-white/5 transition-all text-left"
                    >
                      <User size={15} className="text-gray-400" />
                      Profilim
                    </button>
                    <div className="border-t border-white/8 mt-1 pt-1">
                      <button
                        onClick={handleLogout}
                        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-red-400 hover:text-red-300 hover:bg-red-500/10 transition-all text-left"
                      >
                        <LogOut size={15} />
                        Çıkış Yap
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Mobile Menu Toggle */}
          <button
            className="lg:hidden w-9 h-9 flex items-center justify-center rounded-xl text-gray-400 hover:text-white hover:bg-white/8 transition-all"
            onClick={() => setMenuOpen(!menuOpen)}
          >
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {/* Mobile Menu */}
      {menuOpen && (
        <div className="lg:hidden glass-dark border-t border-white/8 px-6 py-5 flex flex-col gap-2">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.key}
              onClick={() => handlePageClick(item.key)}
              className={`text-left text-sm font-medium px-3 py-2.5 rounded-xl transition-all ${
                activePage === item.key
                  ? "text-white bg-purple-600/20 border border-purple-500/40"
                  : "text-gray-300 hover:text-white hover:bg-white/5"
              }`}
            >
              {item.label}
            </button>
          ))}
          <div className="border-t border-white/8 pt-2 mt-1 space-y-1">
            {!isLoggedIn ? (
              <>
                <button
                  onClick={() => { setMenuOpen(false); onLoginClick(); }}
                  className="w-full flex items-center gap-2 text-gray-300 hover:text-white hover:bg-white/5 transition-all text-sm font-medium px-3 py-2.5 rounded-xl"
                >
                  <LogIn size={16} /> Giriş Yap
                </button>
                <button
                  onClick={() => { setMenuOpen(false); onRegisterClick(); }}
                  className="w-full flex items-center gap-2 text-purple-300 hover:text-white hover:bg-purple-500/10 transition-all text-sm font-medium px-3 py-2.5 rounded-xl"
                >
                  <UserPlus size={16} /> Üye Ol
                </button>
              </>
            ) : (
              <>
                {isAdmin && (
                  <button
                    onClick={() => { setMenuOpen(false); onAdminClick(); }}
                    className="w-full flex items-center gap-2 text-purple-400 hover:text-purple-300 hover:bg-purple-500/10 transition-all text-sm font-medium px-3 py-2.5 rounded-xl"
                  >
                    <ShieldCheck size={16} /> Admin Paneli
                  </button>
                )}
                <button
                  onClick={() => { setMenuOpen(false); handleLogout(); }}
                  className="w-full flex items-center gap-2 text-red-400 hover:text-red-300 hover:bg-red-500/10 transition-all text-sm font-medium px-3 py-2.5 rounded-xl"
                >
                  <LogOut size={16} /> Çıkış Yap
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </nav>
  );
}
