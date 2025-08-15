// ===== script.js =====
(function(){
  const STORAGE_KEY = 'mgcp_projects_v3';
  const TEAMS_KEY = 'mgcp_teams_v3';

  // Default teams
  let teams = [
    { id:'gypsum', name:'Gypsum Team', color:getCSS('--team-gypsum') || '#1abc9c' },
    { id:'paint', name:'Gypsum Paint Team', color:getCSS('--team-paint') || '#f39c12' },
    { id:'wiring', name:'Wiring Team', color:getCSS('--team-wiring') || '#9b59b6' },
    { id:'ac', name:'AC Team', color:getCSS('--team-ac') || '#3498db' },
    { id:'plumbing', name:'Plumbing Team', color:getCSS('--team-plumbing') || '#e67e22' },
    { id:'other', name:'Other', color:getCSS('--team-other') || '#7f8c8d' },
  ];
  let projects = [];

  function getCSS(varName){
    return getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
  }
  function loadAll(){
    try{
      const p = localStorage.getItem(STORAGE_KEY);
      projects = p ? JSON.parse(p) : [];
    }catch{ projects = []; }
    try{
      const t = localStorage.getItem(TEAMS_KEY);
      if(t){ const parsed = JSON.parse(t); if(Array.isArray(parsed)) teams = parsed; }
    }catch{}
  }
  function saveAll(){
    localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
    localStorage.setItem(TEAMS_KEY, JSON.stringify(teams));
  }

  // ===== Router =====
  document.addEventListener('DOMContentLoaded', ()=>{
    loadAll();
    const page = document.body.dataset.page;
    if(page==='planner') initPlanner();
    if(page==='dashboard') initDashboard();
  });

  // ===== Shared Gantt Builder =====
  function buildGantt({mount, rows, headerLabel='Team'}){
    mount.innerHTML = '';

    const allTasks = [];
    rows.forEach(r=> r.tasks.forEach(t=>allTasks.push(t)) );
    if(allTasks.length===0){
      mount.appendChild(document.createTextNode('No tasks yet.'));
      return;
    }

    const starts = allTasks.map(t=>t.start).filter(Boolean);
    const ends = allTasks.map(t=>t.end).filter(Boolean);
    const minDate = new Date(Math.min.apply(null, starts));
    const maxDate = new Date(Math.max.apply(null, ends));
    const totalDays = diffDays(minDate, maxDate) + 1;

    // container
    const gantt = document.createElement('div');
    gantt.className = 'gantt _limit';
    // We'll limit visible days width via JS (label + var(--visible-days) cells)
    // Measure label width after we add header.
    const head = document.createElement('div'); head.className='gantt-head';

    // months row
    const months = document.createElement('div'); months.className='gantt-months';
    const mlab = document.createElement('div'); mlab.className='gantt-label'; mlab.textContent = headerLabel;
    months.appendChild(mlab);
    const spans = monthSpans(minDate, maxDate);
    spans.forEach(sp=>{
      const m = document.createElement('div');
      m.className='gmonth';
      m.style.width = `calc(${sp.length} * var(--day-width))`;
      m.textContent = sp.label;
      months.appendChild(m);
    });
    head.appendChild(months);

    // days row
    const days = document.createElement('div'); days.className='gantt-days';
    const dlab = document.createElement('div'); dlab.className='gantt-label'; dlab.textContent = ' ';
    days.appendChild(dlab);
    for(let i=0;i<totalDays;i++){
      const d = addDays(minDate, i);
      const cell = document.createElement('div'); cell.className='gcell'; cell.textContent = d.getDate();
      cell.title = d.toDateString();
      days.appendChild(cell);
    }
    head.appendChild(days);
    gantt.appendChild(head);

    // now rows
    rows.forEach(row=>{
      const r = document.createElement('div'); r.className='gantt-row';

      const label = document.createElement('div'); label.className='gantt-label'; label.textContent = row.label;
      r.appendChild(label);

      const canvas = document.createElement('div'); canvas.className='gantt-canvas';
      canvas.style.width = `calc(${totalDays} * var(--day-width))`;

      // Bars
      row.tasks.forEach(t=>{
        if(!t.start || !t.end) return;
        const left = diffDays(minDate, t.start);
        const dur = diffDays(t.start, t.end) + 1;
        const bar = document.createElement('div');
        bar.className = 'gantt-bar';
        bar.style.left = `calc(${left} * var(--day-width))`;
        bar.style.width = `calc(${dur} * var(--day-width))`;
        bar.style.background = t.color || '#777';
        const m = t.start.toLocaleString(undefined,{month:'short'});
        bar.textContent = `${t.text} (${m})`;
        bar.title = `${t.tooltip || t.text}\n${formatDateDMY(t.start)} - ${formatDateDMY(t.end)}`;
        canvas.appendChild(bar);
      });

      // Overlap lane (only one per row)
      const lane = document.createElement('div'); lane.className = 'overlap-lane';
      // Build per-day overlap cells
      for(let i=0;i<totalDays;i++){
        const d = addDays(minDate, i);
        const overlapping = row.tasks.filter(t=>coversDay(t.start,t.end,d));
        if(overlapping.length > 1){
          const cell = document.createElement('div');
          cell.className = 'overlap-cell';
          cell.style.left = `calc(${i} * var(--day-width))`;
          cell.style.width = `var(--day-width)`;
          overlapping.forEach(t=>{
            const sw = document.createElement('div');
            sw.className = 'overlap-swatch';
            sw.style.background = t.swatchColor || t.color || '#777';
            cell.appendChild(sw);
          });
          lane.appendChild(cell);
        }
      }
      canvas.appendChild(lane);

      r.appendChild(canvas);
      gantt.appendChild(r);
    });

    mount.appendChild(gantt);

    // Limit visible width: label width + N days (CSS var --visible-days)
    # set dynamic max width so viewport shows first N days (14 desktop / 7 mobile)
    from math import isnan
    import re
    def parse_px(v, default):
      try:
        return float(re.sub(r'px$', '', str(v).strip()))
      except:
        return default

    try:
      # obtain computed styles via DOM? Not available here; we rely on CSS defaults. This JS section left intentionally blank in Python.
      pass
    except:
      pass

    // The JS below runs in browser after mount to measure and set width.
    setTimeout(()=>{
      const firstLabel = gantt.querySelector('.gantt-label');
      const labelWidth = firstLabel ? firstLabel.getBoundingClientRect().width : 180;
      const dayWidthPx = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--day-width'));
      let visibleDays = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--visible-days')) || 14;
      const maxW = Math.round(labelWidth + visibleDays * dayWidthPx);
      gantt.style.maxWidth = maxW + 'px';
    },0);
  }

  // ===== Planner =====
  function initPlanner(){
    if(projects.length===0){
      // seed default
      const today = new Date();
      projects.push({
        id: generateUUID(),
        name: 'Default Project',
        areas: [{
          id: generateUUID(),
          name: 'Area A',
          tasks: [{
            id: generateUUID(),
            team: 'gypsum',
            teamNameCustom: '',
            startDate: formatDateDMY(today),
            endDate: formatDateDMY(today),
            notes: '',
            completed: false
          }]
        }]
      });
      saveAll();
    }

    const projectSelect = document.getElementById('project-select');
    const btnNewProject = document.getElementById('btn-new-project');
    const btnDeleteProject = document.getElementById('btn-delete-project');
    const areasContainer = document.getElementById('areas-container');
    const btnAddArea = document.getElementById('btn-add-area');
    const btnDownload = document.getElementById('btn-download');
    const btnGanttView = document.getElementById('btn-gantt-view');
    const btnLegendView = document.getElementById('btn-legend-view');
    const legendContainer = document.getElementById('legend-container');
    const teamLegendList = document.getElementById('team-legend-list');
    const btnAddTeam = document.getElementById('btn-add-team');
    const ganttPlanner = document.getElementById('gantt-planner');

    let currentProjectId = projects[0].id;
    let saveDebounced = debounce(saveAll, 400);

    function renderProjectSelect(){
      projectSelect.innerHTML='';
      projects.forEach(p=>{
        const opt = document.createElement('option');
        opt.value = p.id; opt.textContent = p.name;
        if(p.id===currentProjectId) opt.selected = true;
        projectSelect.appendChild(opt);
      });
    }

    function renderAreas(){
      areasContainer.innerHTML='';
      const project = projects.find(p=>p.id===currentProjectId);
      if(!project) return;

      project.areas.forEach(area=>{
        const areaDiv = document.createElement('div');
        areaDiv.className='area card';
        areaDiv.dataset.areaId = area.id;

        const h = document.createElement('div');
        h.className='area-header';
        const name = document.createElement('input');
        name.className='area-name';
        name.value = area.name;
        name.placeholder='Area name';
        name.addEventListener('input', ()=>{ area.name = name.value; saveDebounced(); renderPlannerGantt(); });

        const delBtn = document.createElement('button');
        delBtn.className='btn btn-danger';
        delBtn.textContent='Delete Area';
        delBtn.onclick = ()=>{
          if(confirm('Delete this area?')){
            project.areas = project.areas.filter(a=>a.id!==area.id);
            saveAll(); renderAreas(); renderPlannerGantt();
          }
        };

        h.appendChild(name); h.appendChild(delBtn);
        areaDiv.appendChild(h);

        const table = document.createElement('table');
        table.className='task-list';
        table.innerHTML = `
          <thead><tr>
            <th>Team</th><th>Start Date</th><th>End Date</th><th>Notes</th><th>Completed</th><th>Delete</th>
          </tr></thead>
          <tbody></tbody>`;
        const tbody = table.querySelector('tbody');

        area.tasks.forEach(task=> tbody.appendChild(buildTaskRow(area, task)) );

        areaDiv.appendChild(table);

        const addTask = document.createElement('button');
        addTask.className='btn btn-secondary';
        addTask.textContent='Add New Task';
        addTask.onclick = ()=>{
          const t = {
            id: generateUUID(),
            team: 'gypsum',
            teamNameCustom: '',
            startDate: formatDateDMY(new Date()),
            endDate: formatDateDMY(new Date()),
            notes:'',
            completed:false
          };
          area.tasks.push(t); saveAll(); renderAreas(); renderPlannerGantt();
        };
        areaDiv.appendChild(addTask);

        areasContainer.appendChild(areaDiv);
      });
    }

    function buildTaskRow(area, task){
      const tr = document.createElement('tr');

      // Team select + custom
      const tdTeam = document.createElement('td');
      const sel = document.createElement('select');
      teams.forEach(tm=>{
        const o = document.createElement('option');
        o.value = tm.id; o.textContent = tm.name;
        if(task.team===tm.id) o.selected=true;
        sel.appendChild(o);
      });
      const custom = document.createElement('input');
      custom.type='text'; custom.placeholder='Enter custom team name'; custom.className='input';
      custom.style.display = (task.team==='other') ? 'block' : 'none';
      if(task.teamNameCustom) custom.value = task.teamNameCustom;

      sel.onchange = ()=>{
        task.team = sel.value;
        if(sel.value==='other'){ custom.style.display='block'; }
        else { custom.style.display='none'; task.teamNameCustom=''; }
        saveAll(); renderPlannerGantt();
      };
      custom.oninput = ()=>{ task.teamNameCustom = custom.value; saveDebounced(); renderPlannerGantt(); };

      tdTeam.appendChild(sel); tdTeam.appendChild(custom);
      tr.appendChild(tdTeam);

      // Dates
      const tdS = document.createElement('td');
      const iS = document.createElement('input'); iS.type='date'; iS.value = toISODate(task.startDate);
      iS.onchange = ()=>{ task.startDate = fromISODate(iS.value); saveDebounced(); renderPlannerGantt(); };
      tdS.appendChild(iS); tr.appendChild(tdS);

      const tdE = document.createElement('td');
      const iE = document.createElement('input'); iE.type='date'; iE.value = toISODate(task.endDate);
      iE.onchange = ()=>{ task.endDate = fromISODate(iE.value); saveDebounced(); renderPlannerGantt(); };
      tdE.appendChild(iE); tr.appendChild(tdE);

      // Notes
      const tdN = document.createElement('td');
      const iN = document.createElement('input'); iN.type='text'; iN.value = task.notes || ''; iN.placeholder='Optional notes';
      iN.oninput = ()=>{ task.notes = iN.value; saveDebounced(); };
      tdN.appendChild(iN); tr.appendChild(tdN);

      // Completed
      const tdC = document.createElement('td');
      const chk = document.createElement('input'); chk.type='checkbox'; chk.checked = !!task.completed;
      chk.onchange = ()=>{ task.completed = chk.checked; saveDebounced(); };
      tdC.appendChild(chk); tr.appendChild(tdC);

      // Delete
      const tdD = document.createElement('td');
      const del = document.createElement('button'); del.className='btn btn-danger delete-task'; del.textContent='Delete';
      del.onclick = ()=>{
        if(confirm('Delete this task?')){
          area.tasks = area.tasks.filter(t=>t.id!==task.id);
          saveAll(); renderAreas(); renderPlannerGantt();
        }
      };
      tdD.appendChild(del); tr.appendChild(tdD);

      return tr;
    }

    function renderLegend(){
      const teamLegendList = document.getElementById('team-legend-list');
      teamLegendList.innerHTML='';
      teams.forEach(tm=>{
        const li = document.createElement('li');
        const color = document.createElement('input'); color.type='color'; color.value = tm.color;
        color.oninput = ()=>{ tm.color = color.value; saveAll(); renderPlannerGantt(); };
        const name = document.createElement('input'); name.type='text'; name.value = tm.name;
        name.oninput = ()=>{ tm.name = name.value; saveDebounced(); };
        const del = document.createElement('button'); del.className='btn btn-danger'; del.textContent='Delete';
        del.disabled = (tm.id==='gypsum' || tm.id==='paint' || tm.id==='other');
        del.title = del.disabled ? 'Default team cannot be deleted' : 'Delete team';
        del.onclick = ()=>{
          if(confirm('Delete this team? Tasks using it will switch to Other.')){
            teams = teams.filter(t=>t.id!==tm.id);
            projects.forEach(p=>p.areas.forEach(a=>a.tasks.forEach(t=>{ if(t.team===tm.id) t.team='other'; })));
            saveAll(); renderLegend(); renderAreas(); renderPlannerGantt();
          }
        };
        li.appendChild(color); li.appendChild(name); li.appendChild(del);
        teamLegendList.appendChild(li);
      });
    }

    function getTeamNameFromKey(key){
      if(key.startsWith('other:')) return key.replace('other:','');
      const t = teams.find(x=>x.id===key);
      return t ? t.name : key;
    }
    function getTeamColorFromKey(key){
      if(key.startsWith('other:')) return teams.find(x=>x.id==='other')?.color || '#777';
      const t = teams.find(x=>x.id===key);
      return t ? t.color : '#777';
    }

    function renderPlannerGantt(){
      const ganttPlanner = document.getElementById('gantt-planner');
      ganttPlanner.innerHTML = '<h2>Project Timeline (by Team)</h2>';
      const project = projects.find(p=>p.id===currentProjectId);
      if(!project) return;

      const all = [];
      project.areas.forEach(a=> a.tasks.forEach(t=> all.push({...t, areaName:a.name})) );
      if(all.length===0){ const p = document.createElement('p'); p.textContent='No tasks yet.'; ganttPlanner.appendChild(p); return; }

      // group by normalized team key
      const byTeam = new Map();
      all.forEach(t=>{
        const key = (t.team==='other' && t.teamNameCustom) ? 'other:' + t.teamNameCustom.toLowerCase() : t.team;
        if(!byTeam.has(key)) byTeam.set(key, []);
        byTeam.get(key).push(t);
      });

      const rows = [];
      byTeam.forEach((tasks, key)=>{
        const teamName = getTeamNameFromKey(key);
        const baseColor = getTeamColorFromKey(key);
        const rowTasks = tasks.map(t=>{
          const s = parseDateDMY(t.startDate), e = parseDateDMY(t.endDate);
          return {
            start: s, end: e,
            color: baseColor,
            // swatch color distinguishes different tasks when overlapping (per area)
            swatchColor: variantFromString(baseColor, (t.areaName||'') + t.id),
            text: (t.areaName||'').split(/\s+/).map(w=>w[0]).join('').toUpperCase() || 'A',
            tooltip: `${teamName} • ${t.areaName}`
          };
        }).filter(x=>x.start && x.end);
        if(rowTasks.length>0) rows.push({ label: teamName, tasks: rowTasks });
      });

      buildGantt({ mount: ganttPlanner, rows, headerLabel:'Team' });
    }

    // Events
    document.getElementById('btn-new-project').onclick = ()=>{
      const name = prompt('New project name?'); if(!name) return;
      const p = { id:generateUUID(), name:name.trim(), areas:[] };
      projects.push(p); currentProjectId = p.id; saveAll(); renderProjectSelect(); renderAreas(); renderPlannerGantt();
    };
    document.getElementById('btn-delete-project').onclick = ()=>{
      if(!confirm('Delete current project?')) return;
      projects = projects.filter(p=>p.id!==currentProjectId);
      if(projects.length===0){
        projects.push({ id:generateUUID(), name:'Default Project', areas:[] });
      }
      currentProjectId = projects[0].id; saveAll(); renderProjectSelect(); renderAreas(); renderPlannerGantt();
    };
    document.getElementById('project-select').onchange = (e)=>{ currentProjectId = e.target.value; renderAreas(); renderPlannerGantt(); };
    document.getElementById('btn-add-area').onclick = ()=>{
      const p = projects.find(x=>x.id===currentProjectId); if(!p) return;
      const nm = prompt('Area name?'); if(!nm) return;
      p.areas.push({ id:generateUUID(), name:nm.trim(), tasks:[] }); saveAll(); renderAreas(); renderPlannerGantt();
    };
    document.getElementById('btn-download').onclick = ()=> downloadPageAsImage('Planner.png');
    document.getElementById('btn-gantt-view').onclick = ()=>{
      document.getElementById('legend-container').classList.add('hidden');
      document.getElementById('btn-legend-view').classList.remove('active');
      document.getElementById('btn-gantt-view').classList.add('active');
      document.getElementById('areas-container').style.display='block';
      document.getElementById('btn-add-area').style.display='inline-block';
      document.getElementById('gantt-planner').style.display='block';
    };
    document.getElementById('btn-legend-view').onclick = ()=>{
      document.getElementById('legend-container').classList.remove('hidden');
      document.getElementById('btn-gantt-view').classList.remove('active');
      document.getElementById('btn-legend-view').classList.add('active');
      document.getElementById('areas-container').style.display='none';
      document.getElementById('btn-add-area').style.display='none';
      document.getElementById('gantt-planner').style.display='none';
    };

    document.getElementById('btn-add-team').onclick = ()=>{
      const nm = prompt('New team name?'); if(!nm) return;
      const id = nm.toLowerCase().replace(/\s+/g,'-');
      if(teams.some(t=>t.id===id)){ alert('Team id already exists'); return; }
      const color = randomColor();
      teams.push({id, name:nm.trim(), color}); saveAll(); renderLegend(); renderAreas(); renderPlannerGantt();
    };

    function randomColor(){
      const letters='0123456789ABCDEF'; let c='#'; for(let i=0;i<6;i++){ c+=letters[Math.floor(Math.random()*16)]; } return c;
    }

    function renderProjectSelect(){
      const projectSelect = document.getElementById('project-select');
      projectSelect.innerHTML='';
      projects.forEach(p=>{
        const opt = document.createElement('option');
        opt.value = p.id; opt.textContent = p.name;
        if(p.id===currentProjectId) opt.selected = true;
        projectSelect.appendChild(opt);
      });
    }

    // initial render
    renderProjectSelect(); renderAreas(); renderLegend(); renderPlannerGantt();
  }

  // ===== Dashboard =====
  function initDashboard(){
    const container = document.getElementById('dashboard-container');
    const btnDownload = document.getElementById('btn-download-dashboard');

    if(!container) return;

    btnDownload.onclick = ()=> downloadPageAsImage('Dashboard.png');

    // collect tasks across all projects for gypsum & paint only
    const collected = {}; // 'gypsum' or 'paint' => [ task ]
    projects.forEach(p=>{
      (p.areas||[]).forEach(a=>{
        (a.tasks||[]).forEach(t=>{
          const norm = (t.team==='other' && t.teamNameCustom) ? t.teamNameCustom.toLowerCase() : (t.team||'').toLowerCase();
          const isGypsum = norm.includes('gypsum');
          const isPaint = norm.includes('paint');
          if(isGypsum) (collected['gypsum'] ||= []).push({...t, areaName:a.name, projectName:p.name, projectId:p.id});
          if(isPaint) (collected['paint'] ||= []).push({...t, areaName:a.name, projectName:p.name, projectId:p.id});
        });
      });
    });

    const projectPalette = {};
    const palette = ['#1abc9c','#3498db','#9b59b6','#f39c12','#e74c3c','#27ae60','#16a085','#8e44ad','#c0392b','#2c3e50'];
    projects.forEach((p,i)=> projectPalette[p.id] = palette[i%palette.length]);

    ['gypsum','paint'].forEach(kind=>{
      if(!collected[kind] || collected[kind].length===0) return;
      const tasks = collected[kind];

      const section = document.createElement('section'); section.className='team-calendar';
      const h2 = document.createElement('h2'); h2.textContent = (kind==='gypsum'?'Gypsum':'Paint'); section.appendChild(h2);
      const timeline = document.createElement('div'); timeline.className='timeline';

      // Build rows: just one row per team kind
      const rows = [{
        label: ' ',
        tasks: tasks.map(t=>{
          const s=parseDateDMY(t.startDate), e=parseDateDMY(t.endDate);
          return {
            start: s, end: e,
            color: projectPalette[t.projectId] || '#666',
            swatchColor: projectPalette[t.projectId] || '#666',
            text: (t.areaName||'').split(/\s+/).map(w=>w[0]).join('').toUpperCase() || 'A',
            tooltip: `${t.projectName} • ${t.areaName}`
          };
        }).filter(x=>x.start && x.end)
      }];

      buildGantt({ mount: timeline, rows, headerLabel: '' });
      section.appendChild(timeline);
      container.appendChild(section);
    });
  }

})();