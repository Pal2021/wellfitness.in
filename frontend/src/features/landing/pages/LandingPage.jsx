import { createElement } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Dumbbell, Sparkles, Utensils, Check } from "lucide-react";
import "./LandingPage.css";
import BrandLogo from '../../../common/components/BrandLogo';
import AssetImage from '../../../common/components/AssetImage';
const benefits = [
  {
    icon: Dumbbell,
    image: '/assets/photos/gym.webp',
    title: "Smarter training.",
    text: "Plan your week, log every set, and see how your lifts progress.",
    to: "/workout",
  },
  {
    icon: Utensils,
    image: '/assets/photos/balanced-meal.webp',
    title: "Better nutrition.",
    text: "Keep your meals, calories, and macros together in a daily diary.",
    to: "/diet",
  },
  {
    icon: Sparkles,
    title: "Personalized AI coaching.",
    text: "Get answers informed by your goals and the activity you save.",
    to: "/ai-coach",
  },
];
export default function LandingPage() {
  return (
    <div className="wf-landing">
      <a className="skip-link" href="#landing-main">
        Skip to content
      </a>
      <header className="landing-header landing-container">
        <Link to="/" className="landing-brand">
          <BrandLogo />
        </Link>
        <Link to="/login" className="app-button app-button--ghost">
          Log in <ArrowRight size={16} />
        </Link>
      </header>
      <main id="landing-main">
        <section className="landing-hero landing-container">
          <div>
            <p className="landing-eyebrow">Your everyday training companion</p>
            <h1>
              Train smarter.
              <br />
              Track your progress.
              <br />
              <span>Get stronger.</span>
            </h1>
            <p className="landing-description">
              Your workouts, nutrition and personal AI coach — together in one
              fitness app.
            </p>
            <div className="landing-actions">
              <Link to="/register" className="app-button app-button--primary">
                Get started <ArrowRight size={18} />
              </Link>
              <Link to="/dashboard" className="app-button app-button--outline">
                Explore the demo
              </Link>
            </div>
            <p className="landing-note">A clear view of the work you put in.</p>
          </div>
          <section
            className="product-preview"
            aria-label="Sample workout preview"
          >
            <div className="preview-heading">
              <span>WellFitness</span>
              <span className="sample-label">Sample data</span>
            </div>
            <p className="landing-eyebrow">Monday · Today’s training</p>
            <h2>Upper body</h2>
            <p className="text-sm text-muted">
              Push / Pull / Legs · 3 exercises
            </p>
            <div className="preview-exercises">
              {[
                ["Bench press", "3 × 8", "60 kg"],
                ["Shoulder press", "3 × 10", "20 kg"],
                ["Triceps pushdown", "3 × 12", "15 kg"],
              ].map(([name, sets, weight]) => (
                <div key={name}>
                  <span className="preview-check">
                    <Check size={16} />
                  </span>
                  <span>
                    <strong>{name}</strong>
                    <small>{sets}</small>
                  </span>
                  <span className="numeric">{weight}</span>
                </div>
              ))}
            </div>
            <Link
              to="/workout"
              className="app-button app-button--primary w-full"
            >
              Explore workouts <ArrowRight size={16} />
            </Link>
            <div className="preview-footer">
              <Sparkles size={18} />
              <span>Your training. A little more perspective.</span>
            </div>
          </section>
        </section>
        <section
          className="landing-benefits landing-container"
          aria-label="Product benefits"
        >
          {benefits.map(({ icon: Icon, image, title, text, to }) => (
            <Link key={to} to={to}>
              {image ? <AssetImage src={image} width={64} height={48} className="h-12 w-16" /> : createElement(Icon, {
                size: 23,
                className: to === "/ai-coach" ? "text-coach" : "text-muted",
              })}
              <h2>{title}</h2>
              <p>{text}</p>
              <span className="text-brand">
                <ArrowRight size={18} />
              </span>
            </Link>
          ))}
        </section>
        <section className="landing-final landing-container">
          <h2>Build a record you can build on.</h2>
          <p>Your next step starts with a plan.</p>
          <Link to="/register" className="app-button app-button--primary">
            Get started <ArrowRight size={16} />
          </Link>
        </section>
      </main>
      <footer className="landing-footer landing-container">
        <BrandLogo />
        <span>Workouts. Nutrition. Progress.</span>
        <Link to="/login">Log in</Link>
      </footer>
    </div>
  );
}
