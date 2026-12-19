import Hero from '../components/Hero.jsx';
import ReportPanel from '../components/ReportPanel.jsx';
import HowItWorks from '../components/HowItWorks.jsx';
import Capabilities from '../components/Capabilities.jsx';
import WhyShopMate from '../components/WhyShopMate.jsx';
import Examples from '../components/Examples.jsx';
import About from '../components/About.jsx';

export default function HomePage({ formProps, run, onExample, onStart, onNavigate, onRetry, onNewRequest, onTrack, notify, reportRef }) {
  const loading = run.status === 'loading';

  return (
    <>
      <Hero formProps={formProps} onExample={onExample} loading={loading} />
      <ReportPanel run={run} onRetry={onRetry} onNewRequest={onNewRequest} onTrack={onTrack} notify={notify} panelRef={reportRef} />
      <HowItWorks />
      <Capabilities onStart={onStart} onNavigate={onNavigate} />
      <WhyShopMate />
      <Examples onExample={onExample} loading={loading} />
      <About />
    </>
  );
}
