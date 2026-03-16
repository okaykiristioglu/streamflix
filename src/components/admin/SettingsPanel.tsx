import { useState, useEffect } from "react";
import { X, Key, Lock, Save, CheckCircle, AlertCircle, Shield, Sparkles, RefreshCw, Users, Trash2, ShieldCheck, ShieldOff, Crown, Calendar } from "lucide-react";
import { useAuth } from "../../context/AuthContext";

const API_BASE = (() => {
  if (typeof window !== "undefined" && window.location.port !== "5173") return "";
  return "http://localhost:3001";
})();

interface User {
  id: number;
  username: string;
  email: string;
  role: "admin" | "user";
  isVip?: boolean;
  vipExpiry?: string | null;
  createdAt: string;
}

interface SettingsPanelProps {
  onClose: () => void;
}

export function SettingsPanel({ onClose }: SettingsPanelProps) {
  const { user: currentUser, refreshUser } = useAuth();
  const [activeTab, setActiveTab] = useState<"general" | "users">("general");
  const [tmdbKey, setTmdbKey] = useState("");
  const [tmdbSaved, setTmdbSaved] = useState(false);
  const [tmdbError, setTmdbError] = useState("");
  const [tmdbTesting, setTmdbTesting] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [passSaved, setPassSaved] = useState(false);
  const [passError, setPassError] = useState("");

  const [users, setUsers] = useState<User[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [userMsg, setUserMsg] = useState("");
  const [userMsgType, setUserMsgType] = useState<"success" | "error">("success");

  // VIP modal state
  const [vipModal, setVipModal] = useState<{ user: User | null; open: boolean }>({ user: null, open: false });
  const [vipExpiry, setVipExpiry] = useState("");
  const [vipSaving, setVipSaving] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem("tmdb_api_key") || "";
    setTmdbKey(saved);
    fetch(`${API_BASE}/api/tmdb-key`)
      .then((r) => r.json())
      .then((d) => { if (d.key) setTmdbKey(d.key); })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (activeTab === "users") loadUsers();
  }, [activeTab]);

  const loadUsers = async () => {
    setUsersLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/auth/users`);
      const data = await res.json();
      setUsers(data);
    } catch {
      showMsg("Kullanıcılar yüklenemedi", "error");
    }
    setUsersLoading(false);
  };

  const showMsg = (msg: string, type: "success" | "error" = "success") => {
    setUserMsg(msg);
    setUserMsgType(type);
    setTimeout(() => setUserMsg(""), 3000);
  };

  const saveTmdbKey = async () => {
    setTmdbError("");
    localStorage.setItem("tmdb_api_key", tmdbKey);
    try {
      await fetch(`${API_BASE}/api/tmdb-key`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: tmdbKey }),
      });
    } catch {}
    setTmdbSaved(true);
    setTimeout(() => setTmdbSaved(false), 2000);
  };

  const testTmdbKey = async () => {
    if (!tmdbKey.trim()) { setTmdbError("API anahtarı boş olamaz"); return; }
    setTmdbTesting(true);
    setTmdbError("");
    try {
      const res = await fetch(`https://api.themoviedb.org/3/configuration?api_key=${tmdbKey}`);
      if (res.ok) {
        setTmdbSaved(true);
        setTimeout(() => setTmdbSaved(false), 2000);
      } else {
        setTmdbError("Geçersiz API anahtarı!");
      }
    } catch {
      setTmdbError("TMDB'ye bağlanılamadı");
    }
    setTmdbTesting(false);
  };

  const saveAdminPassword = async () => {
    setPassError("");
    if (!currentPassword) { setPassError("Mevcut şifre gerekli"); return; }
    if (newPassword.length < 6) { setPassError("Yeni şifre en az 6 karakter olmalı"); return; }
    if (newPassword !== confirmPassword) { setPassError("Şifreler eşleşmiyor"); return; }
    try {
      const res = await fetch(`${API_BASE}/api/auth/change-password`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword, email: currentUser?.email }),
      });
      const data = await res.json();
      if (!res.ok) { setPassError(data.error || "Şifre değiştirilemedi"); return; }
      setPassSaved(true);
      setCurrentPassword(""); setNewPassword(""); setConfirmPassword("");
      setTimeout(() => setPassSaved(false), 2000);
    } catch {
      setPassError("Sunucuya bağlanılamadı");
    }
  };

  const toggleUserRole = async (userId: number, currentRole: string) => {
    const newRole = currentRole === "admin" ? "user" : "admin";
    try {
      await fetch(`${API_BASE}/api/auth/users/${userId}/role`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: newRole }),
      });
      setUsers(prev => prev.map(u => u.id === userId ? { ...u, role: newRole as "admin" | "user" } : u));
      showMsg(`Kullanıcı rolü ${newRole === "admin" ? "Admin" : "Üye"} olarak güncellendi`);
    } catch {
      showMsg("Güncelleme başarısız", "error");
    }
  };

  const deleteUser = async (userId: number) => {
    if (!confirm("Bu kullanıcıyı silmek istediğinizden emin misiniz?")) return;
    try {
      await fetch(`${API_BASE}/api/auth/users/${userId}`, { method: "DELETE" });
      setUsers(prev => prev.filter(u => u.id !== userId));
      showMsg("Kullanıcı silindi");
    } catch {
      showMsg("Silme başarısız", "error");
    }
  };

  const openVipModal = (u: User) => {
    setVipModal({ user: u, open: true });
    // Varsayılan: 1 ay sonrası
    if (u.vipExpiry) {
      setVipExpiry(u.vipExpiry.split("T")[0]);
    } else {
      const d = new Date();
      d.setMonth(d.getMonth() + 1);
      setVipExpiry(d.toISOString().split("T")[0]);
    }
  };

  const saveVip = async (isVip: boolean) => {
    if (!vipModal.user) return;
    setVipSaving(true);
    try {
      const res = await fetch(`${API_BASE}/api/auth/users/${vipModal.user.id}/vip`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          isVip,
          vipExpiry: isVip ? new Date(vipExpiry).toISOString() : null,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setUsers(prev => prev.map(u =>
          u.id === vipModal.user!.id
            ? { ...u, isVip, vipExpiry: isVip ? new Date(vipExpiry).toISOString() : null }
            : u
        ));
        showMsg(isVip ? `✨ ${vipModal.user.username} VIP üye yapıldı!` : `${vipModal.user.username} VIP üyeliği kaldırıldı`);
        // Eğer mevcut kullanıcı ise refresh et
        if (currentUser?.id === vipModal.user.id) refreshUser();
        setVipModal({ user: null, open: false });
      } else {
        showMsg(data.error || "Güncelleme başarısız", "error");
      }
    } catch {
      showMsg("Sunucuya bağlanılamadı", "error");
    }
    setVipSaving(false);
  };

  const removeVip = async (userId: number, username: string) => {
    if (!confirm(`${username} kullanıcısının VIP üyeliğini kaldırmak istediğinizden emin misiniz?`)) return;
    try {
      await fetch(`${API_BASE}/api/auth/users/${userId}/vip`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isVip: false, vipExpiry: null }),
      });
      setUsers(prev => prev.map(u => u.id === userId ? { ...u, isVip: false, vipExpiry: null } : u));
      showMsg(`${username} VIP üyeliği kaldırıldı`);
      if (currentUser?.id === userId) refreshUser();
    } catch {
      showMsg("Güncelleme başarısız", "error");
    }
  };

  const formatVipExpiry = (expiry?: string | null) => {
    if (!expiry) return "Süresiz";
    const d = new Date(expiry);
    const now = new Date();
    const diffDays = Math.ceil((d.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays < 0) return "Süresi doldu";
    if (diffDays === 0) return "Bugün bitiyor";
    if (diffDays === 1) return "Yarın bitiyor";
    return `${diffDays} gün kaldı (${d.toLocaleDateString("tr-TR")})`;
  };

  const isVipExpired = (expiry?: string | null) => {
    if (!expiry) return false;
    return new Date(expiry) < new Date();
  };

  return (
    <div className="fixed inset-0 z-[300] flex items-center justify-center p-4" style={{ background: "rgba(5,5,7,0.88)", backdropFilter: "blur(16px)" }}>
      <div className="w-full max-w-2xl rounded-3xl border overflow-hidden shadow-2xl" style={{ background: "linear-gradient(135deg, #0a0a16 0%, #080810 100%)", borderColor: "rgba(255,255,255,0.08)" }}>
        {/* Header */}
        <div className="flex items-center justify-between px-7 py-5 border-b" style={{ borderColor: "rgba(255,255,255,0.06)" }}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-600 to-pink-600 flex items-center justify-center">
              <Shield size={18} className="text-white" />
            </div>
            <div>
              <h2 className="text-white font-bold text-lg">Sistem Ayarları</h2>
              <p className="text-gray-500 text-xs">API anahtarları, şifre ve kullanıcı yönetimi</p>
            </div>
          </div>
          <button onClick={onClose} className="w-9 h-9 rounded-xl glass border border-white/10 flex items-center justify-center text-gray-400 hover:text-white transition-all">
            <X size={16} />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex px-7 pt-5 gap-2">
          {[
            { id: "general", label: "Genel Ayarlar", icon: Sparkles },
            { id: "users", label: "Kullanıcılar", icon: Users },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setActiveTab(id as "general" | "users")}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all border ${
                activeTab === id
                  ? "bg-gradient-to-r from-purple-600/30 to-violet-600/20 text-white border-purple-500/30"
                  : "text-gray-500 border-transparent hover:text-gray-300 hover:bg-white/5"
              }`}
            >
              <Icon size={15} />
              {label}
            </button>
          ))}
        </div>

        <div className="px-7 py-6 space-y-5 max-h-[65vh] overflow-y-auto">
          {activeTab === "general" && (
            <>
              {/* TMDB API Key */}
              <div className="rounded-2xl border p-5" style={{ background: "rgba(255,255,255,0.02)", borderColor: "rgba(255,255,255,0.07)" }}>
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-9 h-9 rounded-xl bg-blue-600/20 border border-blue-500/20 flex items-center justify-center">
                    <Key size={16} className="text-blue-400" />
                  </div>
                  <div>
                    <h3 className="text-white font-semibold text-sm">TMDB API Anahtarı</h3>
                    <p className="text-gray-500 text-xs">themoviedb.org'dan ücretsiz alabilirsiniz</p>
                  </div>
                </div>
                <div className="space-y-3">
                  <input
                    type="text"
                    value={tmdbKey}
                    onChange={(e) => setTmdbKey(e.target.value)}
                    placeholder="API anahtarınızı buraya yapıştırın..."
                    className="w-full glass border border-white/8 text-white placeholder-gray-600 rounded-xl px-4 py-3 text-sm outline-none focus:border-purple-500/50 font-mono"
                    style={{ background: "rgba(255,255,255,0.03)" }}
                  />
                  {tmdbError && (
                    <div className="flex items-center gap-2 text-red-400 text-xs px-3 py-2 rounded-lg border" style={{ background: "rgba(239,68,68,0.08)", borderColor: "rgba(239,68,68,0.2)" }}>
                      <AlertCircle size={13} /> {tmdbError}
                    </div>
                  )}
                  {tmdbSaved && (
                    <div className="flex items-center gap-2 text-green-400 text-xs px-3 py-2 rounded-lg border" style={{ background: "rgba(34,197,94,0.08)", borderColor: "rgba(34,197,94,0.2)" }}>
                      <CheckCircle size={13} /> API anahtarı kaydedildi ve doğrulandı!
                    </div>
                  )}
                  <div className="flex gap-2">
                    <button onClick={testTmdbKey} disabled={tmdbTesting} className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-blue-300 border border-blue-500/30 hover:bg-blue-500/10 transition-all disabled:opacity-50">
                      {tmdbTesting ? <RefreshCw size={14} className="animate-spin" /> : <Key size={14} />}
                      Test Et
                    </button>
                    <button onClick={saveTmdbKey} className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-500 hover:to-blue-600 text-white transition-all">
                      <Save size={14} />
                      Kaydet
                    </button>
                  </div>
                </div>
              </div>

              {/* Şifre Değiştir */}
              <div className="rounded-2xl border p-5" style={{ background: "rgba(255,255,255,0.02)", borderColor: "rgba(255,255,255,0.07)" }}>
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-9 h-9 rounded-xl bg-purple-600/20 border border-purple-500/20 flex items-center justify-center">
                    <Lock size={16} className="text-purple-400" />
                  </div>
                  <div>
                    <h3 className="text-white font-semibold text-sm">Şifre Değiştir</h3>
                    <p className="text-gray-500 text-xs">Hesap şifrenizi güncelleyin</p>
                  </div>
                </div>
                <div className="space-y-3">
                  {[
                    { label: "Mevcut Şifre", value: currentPassword, setter: setCurrentPassword },
                    { label: "Yeni Şifre", value: newPassword, setter: setNewPassword },
                    { label: "Yeni Şifre Tekrar", value: confirmPassword, setter: setConfirmPassword },
                  ].map(({ label, value, setter }, i) => (
                    <div key={i}>
                      <label className="block text-gray-500 text-xs mb-1.5">{label}</label>
                      <div className="relative">
                        <Lock size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-600" />
                        <input
                          type={showPasswords ? "text" : "password"}
                          value={value}
                          onChange={(e) => setter(e.target.value)}
                          placeholder="••••••••"
                          className="w-full glass border border-white/8 text-white placeholder-gray-600 rounded-xl pl-10 pr-4 py-2.5 text-sm outline-none focus:border-purple-500/50"
                          style={{ background: "rgba(255,255,255,0.03)" }}
                        />
                      </div>
                    </div>
                  ))}
                  <label className="flex items-center gap-2 cursor-pointer w-fit">
                    <input type="checkbox" checked={showPasswords} onChange={(e) => setShowPasswords(e.target.checked)} className="rounded" />
                    <span className="text-gray-500 text-xs">Şifreleri göster</span>
                  </label>
                  {passError && (
                    <div className="flex items-center gap-2 text-red-400 text-xs px-3 py-2 rounded-lg border" style={{ background: "rgba(239,68,68,0.08)", borderColor: "rgba(239,68,68,0.2)" }}>
                      <AlertCircle size={13} /> {passError}
                    </div>
                  )}
                  {passSaved && (
                    <div className="flex items-center gap-2 text-green-400 text-xs px-3 py-2 rounded-lg border" style={{ background: "rgba(34,197,94,0.08)", borderColor: "rgba(34,197,94,0.2)" }}>
                      <CheckCircle size={13} /> Şifre başarıyla değiştirildi!
                    </div>
                  )}
                  <button onClick={saveAdminPassword} className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-gradient-to-r from-purple-600 to-violet-600 hover:from-purple-500 hover:to-violet-500 text-white transition-all">
                    <Save size={14} />
                    Şifreyi Güncelle
                  </button>
                </div>
              </div>
            </>
          )}

          {activeTab === "users" && (
            <div>
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-white font-semibold text-sm flex items-center gap-2">
                  <Users size={16} className="text-purple-400" />
                  Kayıtlı Kullanıcılar ({users.length})
                </h3>
                <button onClick={loadUsers} className="flex items-center gap-1.5 text-xs text-gray-500 hover:text-white transition-colors">
                  <RefreshCw size={12} /> Yenile
                </button>
              </div>

              {userMsg && (
                <div className={`flex items-center gap-2 text-xs px-3 py-2 rounded-xl border mb-4 ${
                  userMsgType === "success"
                    ? "text-green-400 border-green-500/20"
                    : "text-red-400 border-red-500/20"
                }`} style={{ background: userMsgType === "success" ? "rgba(34,197,94,0.08)" : "rgba(239,68,68,0.08)" }}>
                  <CheckCircle size={13} /> {userMsg}
                </div>
              )}

              {usersLoading ? (
                <div className="flex items-center justify-center py-12">
                  <div className="w-6 h-6 border-2 border-purple-500/30 border-t-purple-500 rounded-full animate-spin" />
                </div>
              ) : users.length === 0 ? (
                <div className="text-center py-12 text-gray-600">
                  <Users size={32} className="mx-auto mb-3 opacity-30" />
                  <p className="text-sm">Henüz kayıtlı kullanıcı yok</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {users.map((u) => {
                    const vipActive = u.isVip && !isVipExpired(u.vipExpiry);
                    const vipExpired = u.isVip && isVipExpired(u.vipExpiry);
                    return (
                      <div key={u.id} className="rounded-2xl border transition-all hover:border-white/10 overflow-hidden" style={{ background: "rgba(255,255,255,0.02)", borderColor: "rgba(255,255,255,0.05)" }}>
                        <div className="flex items-center gap-4 px-4 py-3.5">
                          {/* Avatar */}
                          <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-white font-bold text-sm flex-shrink-0 ${
                            u.role === "admin"
                              ? "bg-gradient-to-br from-purple-600 to-pink-600"
                              : vipActive
                              ? "bg-gradient-to-br from-yellow-500 to-orange-500"
                              : "bg-gradient-to-br from-gray-600 to-gray-700"
                          }`}>
                            {vipActive ? <Crown size={18} /> : u.username[0]?.toUpperCase()}
                          </div>

                          {/* Info */}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="text-white text-sm font-semibold">{u.username}</p>
                              {/* Rol rozeti */}
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-lg border ${
                                u.role === "admin"
                                  ? "text-purple-300 bg-purple-500/15 border-purple-500/20"
                                  : "text-gray-400 bg-white/5 border-white/8"
                              }`}>
                                {u.role === "admin" ? "Admin" : "Üye"}
                              </span>
                              {/* VIP rozeti */}
                              {vipActive && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg border text-yellow-300 bg-yellow-500/15 border-yellow-500/20 flex items-center gap-1">
                                  <Crown size={9} /> VIP
                                </span>
                              )}
                              {vipExpired && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg border text-red-300 bg-red-500/10 border-red-500/20">
                                  VIP Süresi Doldu
                                </span>
                              )}
                            </div>
                            <p className="text-gray-500 text-xs">{u.email}</p>
                            {/* VIP bitiş tarihi */}
                            {u.isVip && u.vipExpiry && (
                              <p className={`text-xs mt-0.5 flex items-center gap-1 ${
                                isVipExpired(u.vipExpiry) ? "text-red-400" : "text-yellow-500/70"
                              }`}>
                                <Calendar size={10} />
                                {formatVipExpiry(u.vipExpiry)}
                              </p>
                            )}
                          </div>

                          {/* Actions */}
                          <div className="flex items-center gap-1.5 flex-shrink-0">
                            {/* VIP Butonu */}
                            {u.role !== "admin" && (
                              vipActive || vipExpired ? (
                                <button
                                  onClick={() => removeVip(u.id, u.username)}
                                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all border text-orange-400 border-orange-500/20 hover:bg-orange-500/10"
                                  title="VIP üyeliği kaldır"
                                >
                                  <Crown size={12} />
                                  VIP Kaldır
                                </button>
                              ) : (
                                <button
                                  onClick={() => openVipModal(u)}
                                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all border text-yellow-400 border-yellow-500/20 hover:bg-yellow-500/10"
                                  title="VIP yap"
                                >
                                  <Crown size={12} />
                                  VIP Yap
                                </button>
                              )
                            )}

                            {/* Admin Butonu */}
                            <button
                              onClick={() => toggleUserRole(u.id, u.role)}
                              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all border ${
                                u.role === "admin"
                                  ? "text-orange-400 border-orange-500/20 hover:bg-orange-500/10"
                                  : "text-purple-400 border-purple-500/20 hover:bg-purple-500/10"
                              }`}
                              title={u.role === "admin" ? "Admin yetkisini kaldır" : "Admin yap"}
                            >
                              {u.role === "admin" ? <ShieldOff size={12} /> : <ShieldCheck size={12} />}
                              {u.role === "admin" ? "Yetki Al" : "Admin Yap"}
                            </button>

                            {/* Sil */}
                            <button
                              onClick={() => deleteUser(u.id)}
                              className="w-8 h-8 flex items-center justify-center rounded-xl text-gray-600 hover:text-red-400 hover:bg-red-500/10 border border-transparent hover:border-red-500/20 transition-all"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* VIP Modal */}
      {vipModal.open && vipModal.user && (
        <div className="fixed inset-0 z-[400] flex items-center justify-center p-4" style={{ background: "rgba(5,5,7,0.7)", backdropFilter: "blur(8px)" }}>
          <div className="w-full max-w-sm rounded-3xl border overflow-hidden shadow-2xl" style={{ background: "linear-gradient(135deg, #0f0a00 0%, #1a0f00 100%)", borderColor: "rgba(234,179,8,0.2)" }}>
            {/* Header */}
            <div className="px-6 pt-6 pb-4 text-center border-b" style={{ borderColor: "rgba(234,179,8,0.1)" }}>
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-yellow-500 to-orange-500 flex items-center justify-center mx-auto mb-4 shadow-[0_0_30px_rgba(234,179,8,0.4)]">
                <Crown size={28} className="text-white" />
              </div>
              <h3 className="text-white font-black text-xl mb-1">VIP Üyelik Ver</h3>
              <p className="text-yellow-500/70 text-sm">
                <span className="text-yellow-400 font-semibold">{vipModal.user.username}</span> kullanıcısına VIP üyelik ver
              </p>
            </div>

            <div className="p-6 space-y-5">
              {/* Bitiş Tarihi */}
              <div>
                <label className="block text-yellow-400/80 text-xs font-semibold mb-2 uppercase tracking-wider flex items-center gap-1.5">
                  <Calendar size={12} />
                  VIP Bitiş Tarihi
                </label>
                <input
                  type="date"
                  value={vipExpiry}
                  onChange={(e) => setVipExpiry(e.target.value)}
                  min={new Date().toISOString().split("T")[0]}
                  className="w-full rounded-xl px-4 py-3 text-sm text-white outline-none border border-yellow-500/20 focus:border-yellow-500/50 transition-colors"
                  style={{ background: "rgba(234,179,8,0.05)", colorScheme: "dark" }}
                />
                <p className="text-yellow-500/50 text-xs mt-1.5">Seçilen tarihten sonra üye otomatik normal üye olur</p>
              </div>

              {/* Hızlı Seçim */}
              <div>
                <label className="block text-gray-500 text-xs mb-2">Hızlı Seçim</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { label: "1 Ay", months: 1 },
                    { label: "3 Ay", months: 3 },
                    { label: "6 Ay", months: 6 },
                    { label: "1 Yıl", months: 12 },
                    { label: "2 Yıl", months: 24 },
                    { label: "Süresiz", months: 0 },
                  ].map(({ label, months }) => (
                    <button
                      key={label}
                      onClick={() => {
                        if (months === 0) {
                          setVipExpiry("");
                        } else {
                          const d = new Date();
                          d.setMonth(d.getMonth() + months);
                          setVipExpiry(d.toISOString().split("T")[0]);
                        }
                      }}
                      className="py-2 px-3 rounded-xl text-xs font-semibold border border-yellow-500/20 text-yellow-400 hover:bg-yellow-500/10 transition-all"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Buttons */}
              <div className="flex gap-3 pt-2">
                <button
                  onClick={() => setVipModal({ user: null, open: false })}
                  className="flex-1 py-3 rounded-xl border border-white/10 text-gray-400 hover:text-white hover:bg-white/5 text-sm font-semibold transition-all"
                >
                  İptal
                </button>
                <button
                  onClick={() => saveVip(true)}
                  disabled={vipSaving}
                  className="flex-1 py-3 rounded-xl bg-gradient-to-r from-yellow-500 to-orange-500 hover:from-yellow-400 hover:to-orange-400 text-white font-bold text-sm transition-all shadow-[0_0_20px_rgba(234,179,8,0.3)] disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {vipSaving ? (
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : (
                    <><Crown size={16} /> VIP Yap</>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
