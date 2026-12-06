import { convertTorqueMission, readImportedMissions, saveImportedMission, type TorqueMissionDocument, type TorqueMissionSummary } from './TorqueMission';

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
  masthead.append(brand, create('span', 'pq-menu__version', 'WEB EDITION'));

  const layout = create('div', 'pq-menu__layout');
  const navigation = create('nav', 'pq-menu__navigation');
  navigation.setAttribute('aria-label', 'Main menu');
  const preview = create('section', 'pq-menu__preview');
  preview.setAttribute('aria-label', 'Mission information');

  const previewEyebrow = create('p', 'pq-menu__eyebrow', 'Welcome, Marble');
  const previewTitle = create('h2', 'pq-menu__preview-title', 'Choose your next run');
  const previewCopy = create('p', 'pq-menu__preview-copy', 'Browse the local mission list, inspect TorqueScript files, or open the PQ-Web game demo.');
  const previewStats = create('div', 'pq-menu__stats');
  previewStats.append(stat('MISSIONS', 'Mission browser'), stat('CONTROLS', 'Keyboard + touch'), stat('FORMAT', 'TorqueScript import'));
  preview.append(previewEyebrow, previewTitle, previewCopy, previewStats);

  const fileInput = create('input', 'pq-menu__file-input');
  fileInput.type = 'file';
  fileInput.accept = '.cs,.mis,.mcs,text/plain';
  fileInput.multiple = true;
  fileInput.setAttribute('aria-label', 'Import TorqueScript mission files');
  const status = create('p', 'pq-menu__status');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');

  const actionList = create('div', 'pq-menu__actions');
  const addAction = (label: string, kind: string, action: () => void) => {
    const button = create('button', `pq-menu__button pq-menu__button--${kind}`, label);
    button.type = 'button';
    button.addEventListener('click', action);
    actionList.append(button);
    return button;
  };

  const enterGame = () => {
    menu.hidden = true;
    appRoot.style.display = '';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  addAction('Play', 'primary', enterGame);
  addAction('Mission Files', 'secondary', () => fileInput.click());
  const optionsButton = addAction('Options', 'secondary', () => { options.hidden = !options.hidden; });
  addAction('Web Catalog', 'secondary', enterGame);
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
    status.textContent = 'Touch control preference saved. Reload to apply.';
  });
  touchLabel.append(touchToggle, create('span', '', 'Enable on-screen touch controls'));
  options.append(touchLabel);
  navigation.append(options);

  const missionSection = create('section', 'pq-menu__missions');
  missionSection.append(create('h2', 'pq-menu__section-title', 'Mission & script files'));
  const missionList = create('div', 'pq-menu__mission-list');
  missionSection.append(missionList);
  preview.append(missionSection);

  const downloadConversion = (fileName: string, documentData: TorqueMissionDocument) => {
    const blob = new Blob([JSON.stringify(documentData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = create('a');
    link.href = url;
    link.download = `${fileName.replace(/\.(mis|mcs|cs)$/i, '')}.pq-web.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const renderMission = (mission: TorqueMissionSummary) => {
    const card = create('article', 'pq-menu__mission-card');
    const titleRow = create('div', 'pq-menu__mission-title-row');
    titleRow.append(create('h3', '', mission.name), create('span', 'pq-menu__file-type', mission.format));
    card.append(
      titleRow,
      create('p', 'pq-menu__mission-description', mission.description),
      create('p', 'pq-menu__mission-meta', `${mission.category} · ${mission.fileName} · ${mission.objectCount} Torque objects`),
      create('p', 'pq-menu__mission-meta', `Author: ${mission.author} · Music: ${mission.music} · Level: ${mission.level} · Gems: ${mission.gems}`)
    );
    if (mission.format === 'mission script' || mission.format === 'script') {
      card.append(create('p', 'pq-menu__safety-note', mission.hasMissionLoader
        ? 'Mission loader found. Only supported declarations are converted; scripts are never executed.'
        : 'Imported for metadata conversion only; TorqueScript is not executed.'));
    }
    const convertButton = create('button', 'pq-menu__convert', 'Download converted JSON');
    convertButton.type = 'button';
    convertButton.addEventListener('click', () => {
      const source = importedSources.get(mission.id);
      if (!source) {
        status.textContent = 'Re-import this file to download its converted JSON.';
        fileInput.click();
        return;
      }
      try {
        downloadConversion(mission.fileName, convertTorqueMission(mission.fileName, source));
        status.textContent = `${mission.name} converted to a PQ-Web JSON document.`;
      } catch (error) {
        status.textContent = error instanceof Error ? error.message : 'Conversion failed.';
      }
    });
    card.append(convertButton);
    return card;
  };

  const importedSources = new Map<string, string>();
  const renderImportedMissions = () => {
    missionList.replaceChildren();
    const missions = readImportedMissions();
    if (!missions.length) {
      missionList.append(create('p', 'pq-menu__empty', 'No files imported. Select .mis, .mcs, or .cs TorqueScript files to convert their supported mission data.'));
      return;
    }
    missions.forEach((mission) => missionList.append(renderMission(mission)));
  };

  const onFiles = async () => {
    for (const file of Array.from(fileInput.files ?? [])) {
      try {
        if (file.size > 2_000_000) throw new Error(`${file.name}: file exceeds 2 MB.`);
        const source = await file.text();
        const converted = convertTorqueMission(file.name, source);
        saveImportedMission(converted.metadata);
        importedSources.set(converted.metadata.id, source);
        previewEyebrow.textContent = `${converted.metadata.format} converted`;
        previewTitle.textContent = converted.metadata.name;
        previewCopy.textContent = converted.metadata.description;
        const skipped = converted.conversion.unsupported.length
          ? ` Unsupported: ${converted.conversion.unsupported.join(', ')}.`
          : '';
        status.textContent = `${file.name}: converted ${converted.objects.length} declarations to safe JSON.${skipped}`;
        downloadConversion(file.name, converted);
      } catch (error) {
        status.textContent = error instanceof Error ? error.message : 'Could not convert that file.';
      }
    }
    renderImportedMissions();
    fileInput.value = '';
  };
  fileInput.addEventListener('change', onFiles);

  const footer = create('footer', 'pq-menu__footer', 'PQ-Web · TorqueScript is converted as data only, never executed');
  menu.append(masthead, layout, status, fileInput, footer);
  layout.append(navigation, preview);
  document.body.append(menu);

  const backButton = create('button', 'pq-menu__return', 'Main Menu');
  backButton.type = 'button';
  backButton.addEventListener('click', () => {
    appRoot.style.display = 'none';
    options.hidden = true;
    menu.hidden = false;
    renderImportedMissions();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  appRoot.querySelector('.header-actions')?.prepend(backButton);

  renderImportedMissions();
  appRoot.style.display = 'none';

  return () => {
    fileInput.removeEventListener('change', onFiles);
    backButton.remove();
    menu.remove();
    appRoot.style.display = '';
  };
}

function stat(label: string, value: string): HTMLElement {
  const item = document.createElement('div');
  item.className = 'pq-menu__stat';
  const labelElement = document.createElement('span');
  labelElement.className = 'pq-menu__stat-label';
  labelElement.textContent = label;
  const valueElement = document.createElement('strong');
  valueElement.textContent = value;
  item.append(labelElement, valueElement);
  return item;
}
