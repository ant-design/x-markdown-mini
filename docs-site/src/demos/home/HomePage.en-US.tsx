import React from 'react';
import HomeStudio from './studio/HomeStudio';
import { EN } from './studio/copy';

// English homepage: hero + live "Markdown → MiniNode[] → mini program" demo + features.
export default function HomePage() {
  return <HomeStudio t={EN} />;
}
