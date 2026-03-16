import { useState } from "react";
import { X, Mail, Lock, User, Eye, EyeOff, Sparkles, ShieldCheck, AlertCircle, CheckCircle } from "lucide-react";
import { useAuth } from "../../context/AuthContext";

interface AuthModalProps {
  onClose: () => void;
  initialMode?: "login" | "register";
}

export function AuthModal({ onClose, initialMode = "login" }: AuthModalProps) {
  const { login, register } = useAuth();
  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [form, setForm] = useState({
    username: "",
    email: "",
    password: "",
    confirmPassword: "",
  });

  const update = (k: string, v: string) => {
    setForm((p) => ({ ...p, [k]: v }));
    setError("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    if (mode === "register") {
      if (!form.username.trim()) { setError("Kullanıcı adı zorunlu"); setLoading(false); return; }
      if (form.password.length < 6) { setError("Şifre en az 6 karakter olmalı"); setLoading(false); return; }
      if (form.password !== form.confirmPassword) { setError("Şifreler eşleşmiyor"); setLoading(false); return; }
      const res = await register(form.username, form.email, form.password);
      if (res.success) {
        setSuccess("Kayıt başarılı! Hoş geldiniz 🎉");
        setTimeout(onClose, 1500);
      } else {
        setError(res.error || "Kayıt başarısız");
      }
    } else {
      const res = await login(form.email, form.password);
      if (res.success) {
        setSuccess("Giriş başarılı!");
        setTimeout(onClose, 800);
      } else {
        setError(res.error || "Giriş başarısız");
      }
    }
    setLoading(false);
  };

  return (
    <div className="fixed inset-0 z-[300] flex items-center justify-center p-4" style={{ background: "rgba(5,5,7,0.85)", backdropFilter: "blur(16px)" }}>
      <div className="w-full max-w-md rounded-3xl border overflow-hidden shadow-2xl" style={{ background: "linear-gradient(135deg, #0a0a16 0%, #080810 100%)", borderColor: "rgba(255,255,255,0.08)" }}>
        {/* Header */}
        <div className="relative px-8 pt-8 pb-6 text-center border-b" style={{ borderColor: "rgba(255,255,255,0.06)" }}>
          <button onClick={onClose} className="absolute top-5 right-5 w-8 h-8 rounded-xl glass border border-white/10 flex items-center justify-center text-gray-400 hover:text-white hover:border-white/20 transition-all">
            <X size={16} />
          </button>
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-purple-600 to-pink-600 flex items-center justify-center mx-auto mb-4 shadow-[0_0_30px_rgba(124,58,237,0.4)]">
            <Sparkles size={24} className="text-white" />
          </div>
          <h2 className="text-white font-black text-2xl mb-1">
            {mode === "login" ? "Tekrar Hoş Geldiniz" : "Hesap Oluştur"}
          </h2>
          <p className="text-gray-500 text-sm">
            {mode === "login" ? "StreamFlix hesabınıza giriş yapın" : "Ücretsiz hesap oluşturun"}
          </p>
        </div>

        {/* Mode Toggle */}
        <div className="px-8 pt-6">
          <div className="flex rounded-xl overflow-hidden border border-white/8 p-1" style={{ background: "rgba(255,255,255,0.03)" }}>
            {(["login", "register"] as const).map((m) => (
              <button
                key={m}
                onClick={() => { setMode(m); setError(""); setSuccess(""); }}
                className={`flex-1 py-2.5 rounded-lg text-sm font-semibold transition-all duration-200 ${
                  mode === m
                    ? "bg-gradient-to-r from-purple-600 to-violet-600 text-white shadow-[0_0_15px_rgba(124,58,237,0.3)]"
                    : "text-gray-500 hover:text-gray-300"
                }`}
              >
                {m === "login" ? "Giriş Yap" : "Üye Ol"}
              </button>
            ))}
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="px-8 py-6 space-y-4">
          {mode === "register" && (
            <div>
              <label className="block text-gray-400 text-xs font-semibold mb-2 uppercase tracking-wider">Kullanıcı Adı</label>
              <div className="relative">
                <User size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-600" />
                <input
                  type="text"
                  value={form.username}
                  onChange={(e) => update("username", e.target.value)}
                  placeholder="kullaniciadi"
                  className="w-full glass border border-white/8 text-white placeholder-gray-600 rounded-xl pl-11 pr-4 py-3 text-sm outline-none focus:border-purple-500/60 transition-colors"
                  style={{ background: "rgba(255,255,255,0.04)" }}
                  required
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-gray-400 text-xs font-semibold mb-2 uppercase tracking-wider">E-posta</label>
            <div className="relative">
              <Mail size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-600" />
              <input
                type="email"
                value={form.email}
                onChange={(e) => update("email", e.target.value)}
                placeholder="ornek@mail.com"
                className="w-full glass border border-white/8 text-white placeholder-gray-600 rounded-xl pl-11 pr-4 py-3 text-sm outline-none focus:border-purple-500/60 transition-colors"
                style={{ background: "rgba(255,255,255,0.04)" }}
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-gray-400 text-xs font-semibold mb-2 uppercase tracking-wider">Şifre</label>
            <div className="relative">
              <Lock size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-600" />
              <input
                type={showPass ? "text" : "password"}
                value={form.password}
                onChange={(e) => update("password", e.target.value)}
                placeholder="••••••••"
                className="w-full glass border border-white/8 text-white placeholder-gray-600 rounded-xl pl-11 pr-11 py-3 text-sm outline-none focus:border-purple-500/60 transition-colors"
                style={{ background: "rgba(255,255,255,0.04)" }}
                required
              />
              <button type="button" onClick={() => setShowPass(!showPass)} className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-600 hover:text-gray-300 transition-colors">
                {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          {mode === "register" && (
            <div>
              <label className="block text-gray-400 text-xs font-semibold mb-2 uppercase tracking-wider">Şifre Tekrar</label>
              <div className="relative">
                <Lock size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-600" />
                <input
                  type={showPass ? "text" : "password"}
                  value={form.confirmPassword}
                  onChange={(e) => update("confirmPassword", e.target.value)}
                  placeholder="••••••••"
                  className="w-full glass border border-white/8 text-white placeholder-gray-600 rounded-xl pl-11 pr-4 py-3 text-sm outline-none focus:border-purple-500/60 transition-colors"
                  style={{ background: "rgba(255,255,255,0.04)" }}
                  required
                />
              </div>
            </div>
          )}

          {/* Error / Success */}
          {error && (
            <div className="flex items-center gap-3 px-4 py-3 rounded-xl border" style={{ background: "rgba(239,68,68,0.08)", borderColor: "rgba(239,68,68,0.2)" }}>
              <AlertCircle size={16} className="text-red-400 flex-shrink-0" />
              <p className="text-red-300 text-sm">{error}</p>
            </div>
          )}
          {success && (
            <div className="flex items-center gap-3 px-4 py-3 rounded-xl border" style={{ background: "rgba(34,197,94,0.08)", borderColor: "rgba(34,197,94,0.2)" }}>
              <CheckCircle size={16} className="text-green-400 flex-shrink-0" />
              <p className="text-green-300 text-sm">{success}</p>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 rounded-xl bg-gradient-to-r from-purple-600 to-violet-600 hover:from-purple-500 hover:to-violet-500 text-white font-bold text-sm transition-all duration-200 shadow-[0_0_25px_rgba(124,58,237,0.35)] hover:shadow-[0_0_35px_rgba(124,58,237,0.5)] disabled:opacity-50 disabled:cursor-not-allowed mt-2"
          >
            {loading ? (
              <span className="flex items-center justify-center gap-2">
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                {mode === "login" ? "Giriş yapılıyor..." : "Kayıt olunuyor..."}
              </span>
            ) : (
              mode === "login" ? "Giriş Yap" : "Hesap Oluştur"
            )}
          </button>

          {/* Admin Note */}
          <div className="flex items-start gap-3 px-4 py-3 rounded-xl border mt-2" style={{ background: "rgba(124,58,237,0.06)", borderColor: "rgba(124,58,237,0.15)" }}>
            <ShieldCheck size={15} className="text-purple-400 flex-shrink-0 mt-0.5" />
            <p className="text-gray-500 text-xs leading-relaxed">
              Admin yetkisi için sistem yöneticisiyle iletişime geçin. Admin paneline sadece yetkili kullanıcılar erişebilir.
            </p>
          </div>
        </form>
      </div>
    </div>
  );
}
