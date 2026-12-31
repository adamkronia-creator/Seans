import { useState } from 'react';
import { IconTicksMk } from '../../components/ChatItem/ChatIcons';
import { TestWallpaper } from '../../components/TestSettings/TestWallpaper';
import { TaskForm } from '../../components/TestSettings/TaskForm';
import { BlankQuestionBody, QuestionPanel } from '../../components/TestSettings/TestBlank';
import { testBlank } from '../../data/testBlank';
import { TASKS } from '../../data/taskContent';
import { exampleValues } from '../../data/taskValues';
import type { FolderScope } from '../../data/folders';
import '../../components/TestSettings/TestDocument.css';

// Выбор в образце хранится только до закрытия настроек и не создаёт попытку.
function SampleQuestion() {
  const [picked, setPicked] = useState(0);
  const blank = testBlank('rses')!;
  return (
    <QuestionPanel index={1}>
      <div className="blank-question">
        <BlankQuestionBody data={blank} index={1} answer={picked} locked={false} onChoose={setPicked} />
      </div>
    </QuestionPanel>
  );
}

export function SampleWallpaper({ scope }: { scope: 'tests' | 'tasks' }) {
  return <TestWallpaper testId={scope === 'tests' ? 'rses' : 'self-compassion'} />;
}

export function ReadingSample({ scope }: { scope: FolderScope }) {
  if (scope === 'chats') return (
    <div className="prefs-sample prefs-sample--chat">
      <p>Встретимся завтра в 15:00? <span>14:35</span></p>
      <p>Да, до встречи! <span>14:36 <IconTicksMk aria-hidden="true" /></span></p>
    </div>
  );
  const task = TASKS['self-compassion'];
  return (
    <div className={`prefs-sample test-document${scope === 'tasks' ? ' task-document' : ''}`}>
      <SampleWallpaper scope={scope} />
      {scope === 'tests' ? <SampleQuestion /> : (
        <TaskForm data={task} form="" only="support" options={{ comment: false, state: false, examples: false }}
          values={exampleValues(task, '')} />
      )}
    </div>
  );
}
