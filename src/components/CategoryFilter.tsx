interface CategoryFilterProps {
  categories: string[];
  selected: string;
  onChange: (category: string) => void;
}

export function CategoryFilter({ categories, selected, onChange }: CategoryFilterProps) {
  return (
    <div
      className="flex gap-2 px-6 md:px-14 overflow-x-auto pb-2 scrollbar-hide"
      style={{ scrollbarWidth: "none" }}
    >
      {categories.map((cat) => (
        <button
          key={cat}
          onClick={() => onChange(cat)}
          className={`flex-shrink-0 px-4 py-2 rounded-xl text-sm font-medium transition-all duration-200 ${
            selected === cat
              ? "bg-gradient-to-r from-purple-600 to-violet-600 text-white shadow-[0_0_15px_rgba(124,58,237,0.4)] border border-purple-500/50"
              : "glass border border-white/8 text-gray-400 hover:border-white/20 hover:text-white hover:bg-white/5"
          }`}
        >
          {cat}
        </button>
      ))}
    </div>
  );
}
