// Envia seed/dados.json para a API resolvendo relacionamentos por nome.
// Uso: node enviar.js [url_base]
// Ex:  node enviar.js http://localhost:8080/api
//      node enviar.js https://portfolio-api-cg4v.onrender.com/api

const fs = require('fs');
const path = require('path');

const API = process.argv[2] || 'http://localhost:8080/api';
const dados = JSON.parse(fs.readFileSync(path.join(__dirname, 'dados.json'), 'utf8'));

// registros criados: tipo -> nome/chave -> resposta da API
const registry = {};

const pkOf = (obj) => {
  const key = Object.keys(obj).find((k) => k.startsWith('pk_'));
  return key ? obj[key] : null;
};

async function post(endpoint, body, label) {
  const res = await fetch(`${API}${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) {
    console.error(`ERRO ${res.status} em ${endpoint} (${label}): ${text}`);
    return null;
  }
  const json = JSON.parse(text);
  console.log(`OK  ${endpoint.padEnd(22)} ${label}`);
  return json;
}

function register(type, key, response) {
  if (!registry[type]) registry[type] = {};
  registry[type][key] = response;
}

function pk(type, name) {
  const rec = registry[type] && registry[type][name];
  if (!rec) throw new Error(`Registro nao encontrado: ${type} "${name}"`);
  return pkOf(rec);
}

async function main() {
  // 1. Sobre mim
  const aboutMe = await post('/sobre-mim', dados.sobreMim, 'sobreMim');
  if (aboutMe) register('aboutMe', 'main', aboutMe);

  // 2. Info cards (vincula automaticamente ao aboutMe criado)
  for (const card of dados.infoCards || []) {
    const body = { ...card, aboutMe: { pk_about_me: pkOf(aboutMe) } };
    await post('/info-cards', body, card.title);
  }

  // 3. Categorias de skills e de tecnologias
  for (const cat of dados.skillCategories || []) {
    const res = await post('/habilidades', cat, cat.name);
    if (res) register('skillCategory', cat.name, res);
  }
  for (const cat of dados.techCategories || []) {
    const res = await post('/categorias-tech', cat, cat.category_name);
    if (res) register('techCategory', cat.category_name, res);
  }

  // 4. Tecnologias (category = nome da techCategory)
  for (const tech of dados.technologies || []) {
    const body = {
      name: tech.name,
      category: { pk_category: pkOf(registry.techCategory[tech.category]) },
    };
    const res = await post('/tecnologias', body, tech.name);
    if (res) register('technology', tech.name, res);
  }

  // 5. Projetos
  for (const project of dados.projects || []) {
    const res = await post('/projetos', project, project.title);
    if (res) register('project', project.title, res);
  }

  // 6. Vínculos projeto <-> tecnologia
  for (const link of dados.projectTechnologies || []) {
    const body = {
      project: { pk_project: pk('project', link.project) },
      technology: { pk_technology: pk('technology', link.technology) },
    };
    await post('/tecnologias-projeto', body, `${link.project} + ${link.technology}`);
  }

  // 7. Destaques de projetos
  for (const h of dados.highlights || []) {
    const body = { description: h.description, project: { pk_project: pk('project', h.project) } };
    await post('/destaques', body, h.project);
  }

  // 8. Certificados
  for (const cert of dados.certificates || []) {
    await post('/certificados', cert, cert.title);
  }

  // 9. Tags e posts
  for (const tag of dados.tags || []) {
    const res = await post('/tags', tag, tag.name);
    if (res) register('tag', tag.name, res);
  }
  for (const postItem of dados.posts || []) {
    const res = await post('/publicacoes', postItem, postItem.title);
    if (res) register('post', postItem.title, res);
  }
  for (const link of dados.postTags || []) {
    const body = {
      post: { pk_post: pk('post', link.post) },
      tag: { pk_tag: pk('tag', link.tag) },
    };
    await post('/post-tags', body, `${link.post} + ${link.tag}`);
  }

  // 10. Estudos atuais
  for (const study of dados.studies || []) {
    await post('/estudos', study, study.title);
  }

  // 11. Skills (category = nome da skillCategory)
  for (const skill of dados.skills || []) {
    const body = {
      name: skill.name,
      percentage: skill.percentage,
      category: { pk_category: pkOf(registry.skillCategory[skill.category]) },
    };
    await post('/skills-detalhes', body, skill.name);
  }

  console.log('\nConcluido!');
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
