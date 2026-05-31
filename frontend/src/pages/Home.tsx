import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../api/client";
import BookCard from "../components/BookCard";
import { useAuthStore } from "../store/authStore";
import type { BookSummary, Category } from "../types";

export default function Home() {
  const user = useAuthStore((s) => s.user);
  const [popular, setPopular] = useState<BookSummary[]>([]);
  const [recommendations, setRecommendations] = useState<BookSummary[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [popRes, catRes] = await Promise.all([
          api.get<{ items: BookSummary[] }>("/books?sort=popular&page_size=8"),
          api.get<Category[]>("/books/categories"),
        ]);
        setPopular(popRes.data.items);
        setCategories(catRes.data);

        if (user) {
          const recRes = await api.get<BookSummary[]>("/me/recommendations?limit=8");
          setRecommendations(recRes.data);
        }
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [user]);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10">
      {/* Hero */}
      <section className="mb-12 text-center">
        <h1 className="text-4xl font-extrabold tracking-tight text-gray-900 sm:text-5xl">
          Your next great read<br />
          <span className="text-brand-600">starts here.</span>
        </h1>
        <p className="mt-4 max-w-xl mx-auto text-lg text-gray-600">
          Thousands of books. Real reviews. Personalised recommendations.
        </p>
        <div className="mt-6 flex items-center justify-center gap-4">
          <Link to="/browse" className="btn-primary px-6 py-3 text-base">Browse all books</Link>
          {!user && <Link to="/register" className="btn-outline px-6 py-3 text-base">Create free account</Link>}
        </div>
      </section>

      {/* Recommendations (logged-in only) */}
      {user && recommendations.length > 0 && (
        <section className="mb-12">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-bold text-gray-900">Recommended for you</h2>
            <Link to="/browse" className="text-sm text-brand-600 hover:underline">See more →</Link>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-4 gap-4">
            {recommendations.map((b) => <BookCard key={b.id} book={b} />)}
          </div>
        </section>
      )}

      {/* Popular books */}
      <section className="mb-12">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-bold text-gray-900">Most reviewed</h2>
          <Link to="/browse?sort=popular" className="text-sm text-brand-600 hover:underline">See all →</Link>
        </div>
        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="card h-72 animate-pulse bg-gray-100" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
            {popular.map((b) => <BookCard key={b.id} book={b} />)}
          </div>
        )}
      </section>

      {/* Category grid */}
      <section>
        <h2 className="text-xl font-bold text-gray-900 mb-4">Browse by genre</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
          {categories.map((cat) => (
            <Link
              key={cat.id}
              to={`/browse?category=${cat.slug}`}
              className="card p-4 hover:border-brand-400 hover:shadow-md transition-all text-center"
            >
              <p className="text-sm font-semibold text-gray-800">{cat.name}</p>
              {cat.description && (
                <p className="mt-1 text-xs text-gray-500 line-clamp-2">{cat.description}</p>
              )}
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
