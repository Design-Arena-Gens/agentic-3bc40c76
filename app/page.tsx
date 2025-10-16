import { VideoAgent } from '../components/VideoAgent';

export default function HomePage() {
  return (
    <main>
      <div className="card" style={{ marginBottom: '2rem' }}>
        <h1>Chitra से Video बनाने वाला AI एजेंट</h1>
        <p className="description">
          बस एक image और छोटा सा prompt दीजिए. हमारा AI एजेंट उस विज़ुअल को cinematic अंदाज़ में animate करके, prompt
          के हिसाब से टेक्स्ट जोड़कर, आपके लिए share करने लायक वीडियो बना देगा.
        </p>
      </div>
      <VideoAgent />
    </main>
  );
}
