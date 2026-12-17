// The readable part of an answer: topic title plus its sections.
// Used on the home page and again on the History page.

import { useMemo } from 'react';
import Icon from './Icon.jsx';
import Markdown from './Markdown.jsx';
import { parseAnswer } from '../services/formatAnswer.js';

const SECTION_ICONS = {
  explain: 'lightbulb',
  points: 'list',
  steps: 'steps',
  example: 'globe',
  terms: 'book',
  summary: 'flag',
  other: 'dot',
};

export default function AnswerBody({ answer, fallbackTitle, titleId }) {
  const parsed = useMemo(() => parseAnswer(answer), [answer]);

  return (
    <div className="answer-body">
      <h2 className="answer-body__title" id={titleId}>
        {parsed.title || fallbackTitle}
      </h2>

      <Markdown>{parsed.intro}</Markdown>

      {parsed.sections.map((section, index) => (
        <section key={`${section.heading}-${index}`} className={`answer-section answer-section--${section.kind}`}>
          <h3 className="answer-section__heading">
            <span className="answer-section__icon">
              <Icon name={SECTION_ICONS[section.kind]} size={18} />
            </span>
            {section.heading}
          </h3>
          <Markdown>{section.body}</Markdown>
        </section>
      ))}
    </div>
  );
}
