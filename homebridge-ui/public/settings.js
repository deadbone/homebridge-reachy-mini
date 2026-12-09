const ui = window.homebridge;
const form = document.getElementById('reachy-settings');
const errorMessage = document.getElementById('reachy-settings-error');

const translations = {
  en: {
    robot: 'Robot', addRobot: 'Add robot', removeRobot: 'Remove robot',
    addMove: 'Add animation', addApp: 'Add app', remove: 'Remove',
    test: 'Test and wake', testing: 'Sending wake request…',
    connected: 'Connected', failed: 'Test failed', awake: 'motors active', asleep: 'asleep', version: 'daemon',
  },
  fr: {
    name: 'Nom de la plateforme', pollInterval: 'Intervalle d’actualisation (secondes)',
    id: 'Identifiant du robot', robotName: 'Nom de l’interrupteur dans Maison', host: 'Nom d’hôte ou adresse IP',
    port: 'Port de l’API', silentMode: 'Afficher l’interrupteur de mode silencieux dans Maison',
    camera: 'Activer la caméra dans Maison', ffmpegPath: 'Chemin de FFmpeg',
    idHelp: 'Conserve cet identifiant si tu changes le nom ou l’adresse du robot.',
    robotNameHelp: 'Nom affiché pour l’interrupteur de réveil et de veille.',
    hostHelp: 'Wireless : adresse du robot. Lite : adresse de l’ordinateur relié en USB.',
    silentModeHelp: 'Coupe le haut-parleur et permet de rétablir son volume précédent.',
    cameraHelp: 'Vignette et direct quand le robot est éveillé. Nécessite FFmpeg sur l’hôte Homebridge.',
    ffmpegPathHelp: 'Facultatif. Indique le chemin de FFmpeg si Homebridge ne le trouve pas automatiquement.',
    moves: 'Raccourcis d’animation', apps: 'Raccourcis d’application',
    shortcutName: 'Nom du raccourci dans Maison', library: 'Bibliothèque', move: 'Identifiant de l’animation',
    app: 'Identifiant de l’application installée',
    moveHelp: 'Identifiant du mouvement dans la bibliothèque sélectionnée, par exemple welcoming1.',
    appHelp: 'Identifiant de l’application indiqué par le service Reachy Mini.',
    robot: 'Robot', addRobot: 'Ajouter un robot', removeRobot: 'Retirer ce robot',
    addMove: 'Ajouter une animation', addApp: 'Ajouter une application', remove: 'Retirer',
    test: 'Tester et réveiller', testing: 'Envoi de la commande de réveil…',
    connected: 'Connecté', failed: 'Échec du test', awake: 'moteurs actifs', asleep: 'en veille', version: 'service',
  },
};

let fieldNumber = 0;

function button(text, style, onClick) {
  const control = document.createElement('button');
  control.type = 'button';
  control.className = `btn btn-sm ${style}`;
  control.textContent = text;
  control.addEventListener('click', onClick);
  return control;
}

function field(key, target, schema, title, update, description = schema.description) {
  const row = document.createElement('div');
  row.className = 'mb-2';
  const label = document.createElement('label');
  label.className = 'd-block';
  row.append(label);
  const control = document.createElement(schema.enum ? 'select' : 'input');
  const value = target[key] ?? schema.default;
  if (schema.type === 'boolean') {
    control.type = 'checkbox';
    control.checked = value === true;
    control.className = 'form-check-input me-2';
    label.append(control, title);
  } else {
    if (schema.enum) {
      for (const choice of schema.enum) {
        const option = document.createElement('option');
        option.value = choice;
        option.textContent = choice;
        control.append(option);
      }
    } else {
      control.type = schema.type === 'integer' ? 'number' : 'text';
      if (schema.minimum !== undefined) control.min = schema.minimum;
      if (schema.maximum !== undefined) control.max = schema.maximum;
      if (schema.minLength !== undefined) control.minLength = schema.minLength;
    }
    control.value = value ?? '';
    control.className = schema.enum ? 'form-select' : 'form-control';
    label.append(title, control);
  }
  if (description) {
    const help = document.createElement('small');
    help.id = `reachy-field-help-${++fieldNumber}`;
    help.className = 'form-text';
    help.textContent = description;
    control.setAttribute('aria-describedby', help.id);
    row.append(help);
  }
  const pattern = schema.pattern ? new RegExp(schema.pattern, 'u') : undefined;
  function validate() {
    control.setCustomValidity(!pattern || !control.value || pattern.test(control.value.trim()) ? '' : title);
  }
  validate();
  control.addEventListener('input', () => {
    if (schema.type === 'boolean') {
      target[key] = control.checked;
    } else if (schema.type === 'integer') {
      target[key] = control.value === '' ? undefined : control.valueAsNumber;
    } else {
      target[key] = control.value;
    }
    validate();
    update();
  });
  return { row, control };
}

async function openSettings() {
  const [blocks, { schema }, language] = await Promise.all([
    ui.getPluginConfig(), ui.getPluginConfigSchema(),
    typeof ui.i18nCurrentLang === 'function' ? ui.i18nCurrentLang().catch(() => navigator.language) : navigator.language,
  ]);
  const text = translations[language?.toLowerCase().split('-')[0]] ?? translations.en;
  const config = blocks[0] ?? { platform: 'ReachyMini' };
  const robots = Array.isArray(config.robots) ? config.robots : [];
  const fields = schema.properties;
  const robotSchema = fields.robots.items;
  let writing = Promise.resolve();
  let revision = 0;

  function update() {
    const currentRevision = ++revision;
    ui.disableSaveButton();
    if (!form.checkValidity()) return;
    const updated = structuredClone([config, ...blocks.slice(1)]);
    writing = writing.then(async () => {
      if (currentRevision !== revision) return;
      try {
        await ui.updatePluginConfig(updated);
        if (currentRevision === revision) {
          errorMessage.textContent = '';
          ui.enableSaveButton();
        }
      } catch (error) {
        errorMessage.textContent = error.message;
      }
    });
  }

  function addField(container, object, schema, key, titleKey = key) {
    const definition = schema.properties[key];
    const title = text[titleKey] ?? definition.title;
    const description = text[`${titleKey}Help`] ?? definition.description;
    const { row, control } = field(key, object, definition, title, update, description);
    control.required = schema.required?.includes(key) ?? false;
    container.append(row);
    return control;
  }

  function renderShortcuts(robot, key) {
    const details = document.createElement('details');
    details.className = 'mb-2';
    const schema = robotSchema.properties[key];
    const summary = document.createElement('summary');
    summary.textContent = text[key] ?? schema.title;
    details.append(summary);
    const items = Array.isArray(robot[key]) ? robot[key] : [];
    details.open = items.length > 0;
    for (const [index, item] of items.entries()) {
      const row = document.createElement('div');
      row.className = 'border rounded p-2 mb-2';
      for (const fieldKey of Object.keys(schema.items.properties)) {
        addField(row, item, schema.items, fieldKey, fieldKey === 'name' ? 'shortcutName' : fieldKey);
      }
      row.append(button(text.remove, 'btn-outline-secondary', () => {
        items.splice(index, 1);
        render();
        update();
      }));
      details.append(row);
    }
    details.append(button(key === 'moves' ? text.addMove : text.addApp, 'btn-outline-secondary mt-2', () => {
      items.push({});
      robot[key] = items;
      render();
      update();
    }));
    return details;
  }

  function render() {
    form.replaceChildren();
    addField(form, config, schema, 'name');
    addField(form, config, schema, 'pollInterval');
    addField(form, config, schema, 'ffmpegPath');
    for (const [index, robot] of robots.entries()) {
      const card = document.createElement('fieldset');
      card.className = 'border rounded p-3 my-3';
      const heading = document.createElement('legend');
      heading.className = 'float-none w-auto fs-6 px-1';
      heading.textContent = robot.name || `${text.robot} ${index + 1}`;
      card.append(heading);
      addField(card, robot, robotSchema, 'id');
      addField(card, robot, robotSchema, 'name', 'robotName');
      const host = addField(card, robot, robotSchema, 'host');
      const port = addField(card, robot, robotSchema, 'port');
      addField(card, robot, robotSchema, 'silentMode');
      addField(card, robot, robotSchema, 'camera');
      card.append(renderShortcuts(robot, 'moves'), renderShortcuts(robot, 'apps'));

      const result = document.createElement('p');
      result.className = 'small mt-1 mb-0';
      result.setAttribute('role', 'status');
      const wake = button(text.test, 'btn-outline-primary me-2', async () => {
        if (!host.reportValidity() || !port.reportValidity()) return;
        wake.disabled = true;
        result.textContent = text.testing;
        try {
          const status = await ui.request('/test-and-wake', { host: host.value, port: port.value === '' ? undefined : port.valueAsNumber });
          const version = status.version ? ` · ${text.version} ${status.version}` : '';
          const state = status.awake ? text.awake : text.asleep;
          result.textContent = `${text.connected} · ${status.model}${version} · ${state}`;
        } catch (error) {
          result.textContent = `${text.failed} · ${error.message}`;
        } finally {
          wake.disabled = false;
        }
      });
      card.append(wake, button(text.removeRobot, 'btn-outline-secondary', () => {
        robots.splice(index, 1);
        render();
        update();
      }), result);
      form.append(card);
    }
    form.append(button(text.addRobot, 'btn-outline-primary', () => {
      robots.push({});
      config.robots = robots;
      render();
      update();
    }));
  }

  form.addEventListener('submit', event => event.preventDefault());
  render();
  form.hidden = false;
  if (!form.checkValidity()) ui.disableSaveButton();
}

openSettings().catch(error => {
  errorMessage.textContent = error.message;
  ui.disableSaveButton();
});
