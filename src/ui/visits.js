const LIVE = 'bangalore-metro.pages.dev', // the test link and localhost are not counted
  PROJECT = 'zyhxk1afdy';

/** Counts visits with Microsoft Clarity. It gets the address with the trip in it, but none of the words on the page */
export const countVisits = () => {
  if (location.hostname != LIVE) return;
  document.documentElement.dataset.clarityMask = 'true';
  window.clarity ||= (...values) => (window.clarity.q ||= []).push(values);
  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.clarity.ms/tag/${PROJECT}`;
  document.head.append(script);
};
