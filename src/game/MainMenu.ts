import { parseTorqueMission, readImportedMissions, saveImportedMission, type TorqueMissionSummary } from './TorqueMission';

const create = <K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string) => {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
};

export function installMainMenu(appRoot: HTMLElement): () => void {
  const menu = create('main', 'pq-menu');
  menu.setAttribute('aria-label', 'PlatinumQuest web main menu');

  const masthead = create('header', 'pq-menu__masthead');
  const brand = create('div', 'pq-menu__brand');
  brand.append(create('p', 'pq-menu__eyebrow', 'Marble Blast Platinum'), create('h1', 'pq-menu__title', 'PlatinumQuest'));
  const version = create('span', 'pq-menu__version', 'WEB EDITION');
  masthead.append(brand, version);

  const layout = create('div', 'pq-menu__layout');
  const navigation = create('nav', 'pq-menu__navigation');
  navigation.setAttribute('aria-label', 'Main menu');
  const preview = create('section', 'pq-menu__preview');
  preview.setAttribute('aria-label', 'Mission information');

  const previewEyebrow = create('p', 'pq-menu__eyebrow', 'Welcome, Marble');
  const previewTitle = create('h2', 'pq-menu__preview-title', 'Choose your next run');
  const previewCopy = create('p', 'pq-menu__preview-copy', 'Explore the mission catalog, inspect TorqueScript mission files, or jump into the PQ-Web game demo.');
  const previewStats = create('div', 'pq-menu__stats');
  previewStats.append(
    stat('MISSIONS', 'Mission browser'),
    stat('CONTROLS', 'Keyboard + touch'),
    stat('FORMAT', 'TorqueScript import')
  );
  preview.append(previewEyebrow, previewTitle, previewCopy, previewStats);

  const fileInput = create('input', 'pq-menu__file-input');
  fileInput.type = 'file';
  fileInput.accept = '.cs,.mis,.mcs,text/plain';
  fileInput.multiple = true;
  fileInput.setAttribute('aria-label', 'Import TorqueScript mission files');

  const status = create('p', 'pq-menu__status');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');

  const actions: Array<{ label: string; kind: string; action: () => void }> = [
    { label: 'Play', kind: 'primary', action: () => enterGame() },
    { label: 'Mission Files', kind: 'secondary', action: () => fileInput.click() },
    { label: 'Options', kind: 'secondary', action: () => openOptions() },
    { label: 'Web Catalog', kind: 'secondary', action: () => enterGame() }
  ];

  const showMenu = () => {
    appRoot.style.display = 'none';
    menu.hidden = false;
    renderImportedMissions();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  function enterGame() {
    menu.hidden = true;
    appRoot.style.display = '';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const actionList = create('div', 'pq-menu__actions');
  for (const item of actions) {
    const button = create('button', `pq-menu__button pq-menu__button--${item.kind}`, item.label);
    button.type = 'button';
    button.addEventListener('click', item.action);
    actionList.append(button);
  }
  navigation.append(actionList);

  const options = create('section', 'pq-menu__options');
  options.hidden = true;
  options.append(create('h2', 'pq-menu__section-title', 'Options'));
  const touchLabel = create('label', 'pq-menu__toggle');
  const touchToggle = create('input');
  touchToggle.type = 'checkbox';
  touchToggle.checked = localStorage.getItem('pq-touch-controls') !== 'off';
  touchToggle.addEventListener('change', () => {
    localStorage.setItem('pq-touch-controls', touchToggle.checked ? 'on' : 'off');
    status.textContent = 'Touch control preference saved.';
  });
  touchLabel.append(touchToggle, create('span', '', 'Enable on-screen touch controls'));
  options.append(touchLabel);
  const returnButton = create('button', 'pq-menu__button pq-menu__button--secondary', 'Back to menu');
  returnButton.type = 'button';
  returnButton.addEventListener('click', () => { options.hidden = true; });
  options.append(returnButton);
  navigation.append(options);

  const optionsButton = actionList.querySelector<HTMLButtonElement>('.pq-menu__button:nth-child(3)');
  optionsButton?.addEventListener('click', () => {
    options.hidden = false;
    status.textContent = '';
  });

  const missionSection = create('section', 'pq-menu__missions');
  missionSection.append(create('h2', 'pq-menu__section-title', 'Imported TorqueScript missions'));
  const missionList = create('div', 'pq-menu__mission-list');
  missionSection.append(missionList);

  const renderImportedMissions = () => {
    missionList.replaceChildren();
    const missions = readImportedMissions();
    if (!missions.length) {
      missionList.append(create('p', 'pq-menu__empty', 'No files imported yet. Add .mis, .mcs, or .cs files to inspect mission metadata.'));
      return;
    }
    missions.forEach((mission) => missionList.append(renderMission(mission)));
  };

  const renderMission = (mission: TorqueMissionSummary) => {
    const card = create('article', 'pq-menu__mission-card');
    const titleRow = create('div', 'pq-menu__mission-title-row');
    titleRow.append(create('h3', '', mission.name), create('span', 'pq-menu__file-type', mission.format));
    const details = create('p', 'pq-menu__mission-description', mission.description);
    const metadata = create('p', 'pq-menu__mission-meta', `${mission.category} · ${mission.fileName} · ${mission.objectCount} Torque objects`);
    const facts = create('p', 'pq-menu__mission-meta', `Author: ${mission.author} · Music: ${mission.music} · Level: ${mission.level} · Gems: ${mission.gems}`);
    card.append(titleRow, details, metadata, facts);
    if (mission.format === 'mission script' || mission.format === 'script') {
      card.append(create('p', 'pq-menu__safety-note', mission.hasMissionLoader
        ? 'Mission loader found. Scripts are parsed as data only and are never executed in the browser.'
        : 'Imported for metadata inspection only; TorqueScript is not executed.'));
    }
    return card;
  };

  const onFiles = async () => {
    const files = Array.from(fileInput.files ?? []);
    for (const file of files) {
      try {
        if (file.size > 2_000_000) throw new Error(`${file.name}: file exceeds 2 MB.`);
        const summary = parseTorqueMission(file.name, await file.text());
        saveImportedMission(summary);
        previewEyebrow.textContent = `${summary.format} imported`;
        previewTitle.textContent = summary.name;
        previewCopy.textContent = summary.description;
        status.textContent = `${file.name} added to the local mission list.`;
      } catch (error) {
        status.textContent = error instanceof Error ? error.message : 'Could not inspect that file.';
      }
    }
    renderImportedMissions();
    fileInput.value = '';
  };
  fileInput.addEventListener('change', onFiles);

  const footer = create('footer', 'pq-menu__footer', 'PQ-Web · A browser-based project inspired by the PlatinumQuest experience');
  menu.append(masthead, layout, status, fileInput, footer);
  layout.append(navigation, preview);
  preview.append(missionSection);
  document.body.append(menu);

  const backButton = create('button', 'pq-menu__return', 'Main Menu');
  backButton.type = 'button';
  backButton.addEventListener('click', showMenu);
  appRoot.querySelector('.header-actions')?.prepend(backButton);

  renderImportedMissions();
  showMenu();

  return () => {
    fileInput.removeEventListener('change', onFiles);
    backButton.remove();
    menu.remove();
    appRoot.style.display = '';
  };
}

function stat(label: string, value: string): HTMLElement {
  const item = create('div', 'pq-menu__stat');
  item.append(create('span', 'pq-menu__stat-label', label), create('strong', '', value));
  return item;
}

function openOptions(): void {
  // The actual menu button listener reveals the options panel.
}
