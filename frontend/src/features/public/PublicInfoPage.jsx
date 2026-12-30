import { Link } from 'react-router-dom';
import { Mail, ArrowLeft } from 'lucide-react';
import BrandLogo from '../../common/components/BrandLogo';
import content from './connectionContent.json';
import './PublicInfoPage.css';

export default function PublicInfoPage({ page }) {
  const document = content.pages[page];
  return (
    <div className="public-info">
      <header className="public-info-header"><Link to="/" aria-label="WellFitness home"><BrandLogo /></Link><Link to="/login">Log in</Link></header>
      <main id="public-content">
        <Link className="public-info-back" to="/"><ArrowLeft size={16} aria-hidden="true" />WellFitness home</Link>
        <h1>{document.title}</h1>
        <p className="public-info-intro">{document.intro}</p>
        <p className="public-info-updated">Last updated {content.updated}</p>
        {document.sections.map(section => <section key={section.title}>
          <h2>{section.title}</h2>
          {section.paragraphs?.map(paragraph => <p key={paragraph}>{paragraph}</p>)}
          {section.items && <ul>{section.items.map(item => <li key={item}>{item}</li>)}</ul>}
        </section>)}
        <a className="public-info-contact app-button app-button--secondary" href={`mailto:${content.email}`}><Mail size={18} aria-hidden="true" />Contact {content.publisher}</a>
      </main>
      <footer><nav aria-label="WellFitness information">{Object.entries(content.pages).map(([key, value]) => <Link key={key} to={`/${key}`} aria-current={key === page ? 'page' : undefined}>{key === 'chatgpt' ? 'ChatGPT connection' : value.title}</Link>)}</nav><p>{content.publisher} · {content.country}</p></footer>
    </div>
  );
}
