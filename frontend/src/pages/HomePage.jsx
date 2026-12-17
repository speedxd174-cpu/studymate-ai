import Hero from '../components/Hero.jsx';
import AnswerPanel from '../components/AnswerPanel.jsx';
import HowItWorks from '../components/HowItWorks.jsx';
import Features from '../components/Features.jsx';
import WhyStudyMate from '../components/WhyStudyMate.jsx';
import ExampleQuestions from '../components/ExampleQuestions.jsx';
import About from '../components/About.jsx';

export default function HomePage({ formProps, ask, onExample, onRetry, onNewQuestion, notify, answerRef }) {
  const loading = ask.status === 'loading';

  return (
    <>
      <Hero formProps={formProps} onExample={onExample} loading={loading} />
      <AnswerPanel ask={ask} onRetry={onRetry} onNewQuestion={onNewQuestion} notify={notify} panelRef={answerRef} />
      <HowItWorks />
      <Features />
      <WhyStudyMate />
      <ExampleQuestions onExample={onExample} loading={loading} />
      <About />
    </>
  );
}
