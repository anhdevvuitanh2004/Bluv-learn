import { cloneElement, isValidElement, type ReactNode } from 'react';
import { renderApprovedMdx } from '../lesson-body';

type MdxProps = { components?: Record<string, unknown> } & Record<string, unknown>;

function RoadmapTitle() {
  return null;
}

function RoadmapLessonTitle({ children }: { children?: ReactNode }) {
  return <h4>{children}</h4>;
}

export async function RoadmapContent({ source }: { source: string }) {
  const rendered = await renderApprovedMdx(source);
  if (!isValidElement<MdxProps>(rendered)) return <div>{rendered}</div>;

  return (
    <div>
      {cloneElement(rendered, {
        components: { ...rendered.props.components, h1: RoadmapTitle, h2: RoadmapLessonTitle },
      })}
    </div>
  );
}
