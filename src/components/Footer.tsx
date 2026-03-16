import { Sparkles, Heart } from "lucide-react";

export function Footer() {
  return (
    <footer className="relative mt-20 border-t border-white/5 overflow-hidden">
      {/* BG gradient */}
      <div className="absolute inset-0 bg-gradient-to-t from-purple-950/10 to-transparent pointer-events-none" />
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-96 h-px bg-gradient-to-r from-transparent via-purple-500/40 to-transparent" />

      <div className="relative max-w-screen-2xl mx-auto px-6 md:px-14 py-14">
        {/* Top */}
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-8 mb-10">
          {/* Logo */}
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-purple-600 to-pink-600 flex items-center justify-center">
              <Sparkles size={12} className="text-white" />
            </div>
            <span className="font-black text-xl tracking-tight">
              <span className="gradient-text">Stream</span>
              <span className="text-white">Flix</span>
            </span>
          </div>

          {/* Social */}
          <div className="flex gap-3">
            {["Twitter", "Instagram", "YouTube", "Discord"].map((s) => (
              <button
                key={s}
                className="glass border border-white/8 text-gray-500 hover:text-white hover:border-purple-500/30 transition-all duration-200 text-xs px-3 py-1.5 rounded-lg"
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        {/* Links */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-8 mb-10">
          {[
            { title: "Platform", links: ["Ana Sayfa", "Filmler", "Diziler", "Keşfet"] },
            { title: "Destek", links: ["Yardım Merkezi", "İletişim", "SSS", "Topluluk"] },
            { title: "Şirket", links: ["Hakkımızda", "Kariyer", "Basın", "Blog"] },
            { title: "Yasal", links: ["Gizlilik", "Şartlar", "Çerezler", "Lisans"] },
          ].map((col) => (
            <div key={col.title}>
              <p className="text-white font-semibold text-sm mb-4">{col.title}</p>
              <ul className="space-y-2.5">
                {col.links.map((link) => (
                  <li key={link}>
                    <button className="text-gray-500 hover:text-gray-300 transition-colors text-sm">
                      {link}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* Bottom */}
        <div className="flex flex-col md:flex-row items-center justify-between gap-4 pt-8 border-t border-white/5">
          <p className="text-gray-600 text-xs">
            © 2024 StreamFlix, Inc. Tüm hakları saklıdır.
          </p>
          <p className="text-gray-700 text-xs flex items-center gap-1.5">
            Made with <Heart size={10} className="text-pink-600" fill="currentColor" /> by StreamFlix Team
          </p>
          <div className="flex items-center gap-2">
            <div className="w-1.5 h-1.5 bg-green-500 rounded-full pulse-dot" />
            <span className="text-gray-600 text-xs">Tüm sistemler çalışıyor</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
