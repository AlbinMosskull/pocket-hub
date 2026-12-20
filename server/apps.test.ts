import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { apps } from './apps';

const repo = path.resolve(import.meta.dirname, '..');
const skillsDir = path.join(repo, '.claude/skills');

describe('app registry', () => {
  it('finds every app folder with a server.ts', () => {
    const folders = fs.readdirSync(path.join(repo, 'apps')).filter((id) => fs.existsSync(path.join(repo, 'apps', id, 'server.ts')));
    expect(apps.map((a) => a.id)).toEqual(folders.sort());
  });

  // Skills live in apps/<id>/skills/<name>; Claude Code finds them through links in .claude/skills.
  // Links elsewhere are repo-level skills, not part of any app.
  it('links every app skill from .claude/skills, and nothing else', () => {
    const appSkills = fs.readdirSync(path.join(repo, 'apps')).flatMap((id) => {
      const dir = path.join(repo, 'apps', id, 'skills');
      return fs.existsSync(dir) ? fs.readdirSync(dir).map((name) => ({ name, target: `../../apps/${id}/skills/${name}` })) : [];
    });
    const links = (fs.existsSync(skillsDir) ? fs.readdirSync(skillsDir) : []).map((name) => ({ name, target: fs.readlinkSync(path.join(skillsDir, name)) }))
      .filter((l) => l.target.startsWith('../../apps/'));
    expect(links.sort((a, b) => a.name.localeCompare(b.name))).toEqual(appSkills.sort((a, b) => a.name.localeCompare(b.name)));
  });
});
