import XLSX from 'xlsx-js-style';

/**
 * Exports project WBS data to XLSX with aggregation and premium styling
 */
export const exportProjectToXlsx = (project, tasks, erpRoles, employees) => {
    const fileName = `Export_${project.name}_${new Date().toISOString().split('T')[0]}.xlsx`;

    // 1. Identify all unique ERP Roles and Employees present in the tasks
    const activeErpRoleIds = new Set();
    const activeEmployeeIds = new Set();

    tasks.forEach(task => {
        (task.assignments || []).forEach(as => {
            activeEmployeeIds.add(as.employeeId);
            const emp = employees.find(e => e.id === as.employeeId);
            if (emp?.erpRole?.id) activeErpRoleIds.add(emp.erpRole.id);
            else if (emp?.erpRoleId) activeErpRoleIds.add(emp.erpRoleId);
        });
    });

    const projectErpRoles = erpRoles.filter(r => activeErpRoleIds.has(r.id)).sort((a, b) => a.name.localeCompare(b.name));
    const projectEmployees = employees.filter(e => activeEmployeeIds.has(e.id)).sort((a, b) => (a.fullName || a.name).localeCompare(b.fullName || b.name));

    // 2. Group tasks by SubProject -> Stage -> Epic
    const hierarchy = {};
    const grandAggr = { roleHours: {}, empHours: {} };

    tasks.forEach(task => {
        const subProject = task.subProject || 'Без системы';
        const stageName = task.stage?.name || 'Без этапа';
        const epicName = task.epic?.name || 'Без эпика';

        if (!hierarchy[subProject]) hierarchy[subProject] = {};
        if (!hierarchy[subProject][stageName]) hierarchy[subProject][stageName] = {};
        if (!hierarchy[subProject][stageName][epicName]) hierarchy[subProject][stageName][epicName] = [];

        hierarchy[subProject][stageName][epicName].push(task);
    });

    // 3. Helper to aggregate hours
    const aggregateHours = (taskList) => {
        const roleHours = {};
        const empHours = {};

        taskList.forEach(task => {
            (task.assignments || []).forEach(as => {
                const rd = task.roleDetails?.find(r => r.roleId === as.roleId);
                if (rd) {
                    const hours = (rd.hoursEstimate || 0) * (as.percentage / 100);

                    empHours[as.employeeId] = (empHours[as.employeeId] || 0) + hours;
                    const emp = employees.find(e => e.id === as.employeeId);
                    const erpRoleId = emp?.erpRole?.id || emp?.erpRoleId;
                    if (erpRoleId) {
                        roleHours[erpRoleId] = (roleHours[erpRoleId] || 0) + hours;
                    }

                    // Update Grand Total
                    grandAggr.roleHours[erpRoleId] = (grandAggr.roleHours[erpRoleId] || 0) + hours;
                    grandAggr.empHours[as.employeeId] = (grandAggr.empHours[as.employeeId] || 0) + hours;
                }
            });
        });

        return { roleHours, empHours };
    };

    // --- STYLING CONSTANTS ---
    const BASE_STYLE = {
        alignment: { wrapText: true, vertical: 'center' },
        border: {
            top: { style: 'thin', color: { rgb: "E0E0E0" } },
            bottom: { style: 'thin', color: { rgb: "E0E0E0" } },
            left: { style: 'thin', color: { rgb: "E0E0E0" } },
            right: { style: 'thin', color: { rgb: "E0E0E0" } }
        },
        font: { name: 'Arial', sz: 10 }
    };

    const HEADER_STYLE = {
        ...BASE_STYLE,
        fill: { fgColor: { rgb: "4472C4" } },
        font: { ...BASE_STYLE.font, bold: true, color: { rgb: "FFFFFF" }, sz: 11 },
        alignment: { ...BASE_STYLE.alignment, horizontal: 'center' }
    };

    const SUBPROJECT_STYLE = {
        ...BASE_STYLE,
        fill: { fgColor: { rgb: "D9E1F2" } },
        font: { ...BASE_STYLE.font, bold: true, sz: 11 }
    };

    const STAGE_STYLE = {
        ...BASE_STYLE,
        fill: { fgColor: { rgb: "FFF2CC" } },
        font: { ...BASE_STYLE.font, italic: true }
    };

    const EPIC_STYLE = {
        ...BASE_STYLE,
        fill: { fgColor: { rgb: "F2F2F2" } }
    };

    const TOTAL_STYLE = {
        ...BASE_STYLE,
        fill: { fgColor: { rgb: "E2EFDA" } },
        font: { ...BASE_STYLE.font, bold: true, sz: 12 }
    };

    const NUMERIC_STYLE = {
        alignment: { horizontal: 'right' }
    };

    // 4. Create Workbook
    const wb = XLSX.utils.book_new();

    // 5. Generate Sheet 1 (ERP Roles)
    const generateRoleSheet = () => {
        const rows = [];
        const header = ['Структура', ...projectErpRoles.map(r => r.name)];

        // Push header row
        rows.push(header.map(text => ({ v: text, t: 's', s: HEADER_STYLE })));

        Object.keys(hierarchy).sort().forEach(sub => {
            const subTasks = Object.values(hierarchy[sub]).flatMap(stage => Object.values(stage).flat());
            const subAggr = aggregateHours(subTasks);

            rows.push([
                { v: sub, t: 's', s: SUBPROJECT_STYLE },
                ...projectErpRoles.map(r => ({ v: subAggr.roleHours[r.id] || 0, t: 'n', z: '#,##0.0', s: { ...SUBPROJECT_STYLE, ...NUMERIC_STYLE } }))
            ]);

            Object.keys(hierarchy[sub]).sort().forEach(stage => {
                const stageTasks = Object.values(hierarchy[sub][stage]).flat();
                const stageAggr = aggregateHours(stageTasks);

                rows.push([
                    { v: '    ' + stage, t: 's', s: STAGE_STYLE },
                    ...projectErpRoles.map(r => ({ v: stageAggr.roleHours[r.id] || 0, t: 'n', z: '#,##0.0', s: { ...STAGE_STYLE, ...NUMERIC_STYLE } }))
                ]);

                Object.keys(hierarchy[sub][stage]).sort().forEach(epic => {
                    const epicTasks = hierarchy[sub][stage][epic];
                    const epicAggr = aggregateHours(epicTasks);

                    rows.push([
                        { v: '        ' + epic, t: 's', s: EPIC_STYLE },
                        ...projectErpRoles.map(r => ({ v: epicAggr.roleHours[r.id] || 0, t: 'n', z: '#,##0.0', s: { ...EPIC_STYLE, ...NUMERIC_STYLE } }))
                    ]);
                });
            });
        });

        // Add Grand Total
        rows.push([
            { v: 'ИТОГО', t: 's', s: TOTAL_STYLE },
            ...projectErpRoles.map(r => ({ v: grandAggr.roleHours[r.id] || 0, t: 'n', z: '#,##0.0', s: { ...TOTAL_STYLE, ...NUMERIC_STYLE } }))
        ]);

        const ws = XLSX.utils.aoa_to_sheet(rows);

        // Column Widths
        ws['!cols'] = [
            { wch: 60 }, // Structure column
            ...projectErpRoles.map(() => ({ wch: 18 }))
        ];

        // Freeze Panes (First row and first column)
        ws['!freeze'] = { xSplit: 1, ySplit: 1, topLeftCell: 'B2', activePane: 'bottomRight', state: 'frozen' };

        return ws;
    };

    // 6. Generate Sheet 2 (Employees)
    const generateEmployeeSheet = () => {
        // Reset Grand Total for this sheet's calculation (though it should be the same)
        // Actually grandAggr was updated in generateRoleSheet, let's just use it.
        const rows = [];
        const header = ['Структура', ...projectEmployees.map(e => e.fullName || e.name)];

        rows.push(header.map(text => ({ v: text, t: 's', s: HEADER_STYLE })));

        Object.keys(hierarchy).sort().forEach(sub => {
            const subTasks = Object.values(hierarchy[sub]).flatMap(stage => Object.values(stage).flat());
            const subAggr = aggregateHours(subTasks);

            rows.push([
                { v: sub, t: 's', s: SUBPROJECT_STYLE },
                ...projectEmployees.map(e => ({ v: subAggr.empHours[e.id] || 0, t: 'n', z: '#,##0.0', s: { ...SUBPROJECT_STYLE, ...NUMERIC_STYLE } }))
            ]);

            Object.keys(hierarchy[sub]).sort().forEach(stage => {
                const stageTasks = Object.values(hierarchy[sub][stage]).flat();
                const stageAggr = aggregateHours(stageTasks);

                rows.push([
                    { v: '    ' + stage, t: 's', s: STAGE_STYLE },
                    ...projectEmployees.map(e => ({ v: stageAggr.empHours[e.id] || 0, t: 'n', z: '#,##0.0', s: { ...STAGE_STYLE, ...NUMERIC_STYLE } }))
                ]);

                Object.keys(hierarchy[sub][stage]).sort().forEach(epic => {
                    const epicTasks = hierarchy[sub][stage][epic];
                    const epicAggr = aggregateHours(epicTasks);

                    rows.push([
                        { v: '        ' + epic, t: 's', s: EPIC_STYLE },
                        ...projectEmployees.map(e => ({ v: epicAggr.empHours[e.id] || 0, t: 'n', z: '#,##0.0', s: { ...EPIC_STYLE, ...NUMERIC_STYLE } }))
                    ]);
                });
            });
        });

        rows.push([
            { v: 'ИТОГО', t: 's', s: TOTAL_STYLE },
            ...projectEmployees.map(e => ({ v: grandAggr.empHours[e.id] || 0, t: 'n', z: '#,##0.0', s: { ...TOTAL_STYLE, ...NUMERIC_STYLE } }))
        ]);

        const ws = XLSX.utils.aoa_to_sheet(rows);

        ws['!cols'] = [
            { wch: 60 },
            ...projectEmployees.map(() => ({ wch: 18 }))
        ];

        // Freeze Panes
        ws['!freeze'] = { xSplit: 1, ySplit: 1, topLeftCell: 'B2', activePane: 'bottomRight', state: 'frozen' };

        return ws;
    };

    // Append sheets
    XLSX.utils.book_append_sheet(wb, generateRoleSheet(), 'По ERP ролям');
    XLSX.utils.book_append_sheet(wb, generateEmployeeSheet(), 'По сотрудникам');

    // Save
    XLSX.writeFile(wb, fileName);
};
