(function () {
  'use strict';
  const form = document.querySelector('#local-guide-form');
  const data = document.querySelector('#local-guide-data');
  if (!form || !data) return;

  const { services, states } = JSON.parse(data.textContent);
  const { service, state, city } = form.elements;
  for (const [id, name] of services) service.add(new Option(name, id));
  for (const [id, name] of states) state.add(new Option(name, id));

  function updateCities() {
    const place = states.find(([id]) => id === state.value);
    city.replaceChildren(new Option(place ? 'All cities in this state' : 'Choose a state first', ''));
    city.disabled = !place;
    if (place) for (const [id, name] of place[2]) city.add(new Option(name, id));
  }

  state.addEventListener('change', updateCities);
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!service.value || !state.value) return;
    const route = [service.value, state.value, city.value].filter(Boolean).join('/');
    location.assign('/' + route + '/');
  });
  updateCities();
  form.hidden = false;
})();
