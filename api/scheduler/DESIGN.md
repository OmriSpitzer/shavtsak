# Scheduler definitions

## Summary

A run fills open seats on the three days named by each member’s status. It does not fill the rest of a mission’s month. A member takes a seat only when they are in miluim for the whole span, their rank and qualifications fit that mission, and overlap and rest hold. Finished assignments stay and already count on טבלת צדק.

טבלת צדק is the goal. Each column is one job. Among members who are in miluim and can do that job, the counts stay as close to that column’s mean as possible. The seat goes to the eligible member furthest below that mean. When those gaps match, the member whose gap to the neighboring missions is closest to `HOURS_AFTER_ASSIGNMENT` is chosen. A higher weight, then Hebrew name, breaks a tie. The count and the occupied span update before the next seat. A later pass fills a seat that the first pass left empty, including by moving a generated assignment when that seat can be filled again. A seat nobody can take stays empty.

The run uses the constants in `constants.tsx`: `DEFAULT_ASSIGNMENT_WEIGHT`, `HEBREW_COLLATION`, `MINUTES_IN_A_DAY`, and `HOURS_AFTER_ASSIGNMENT`.

## Symbols

| Symbol | Meaning |
| --- | --- |
| \((M, m)\) | members who can be scheduled, \(m \in M\) |
| \(\kappa\) | a job column on טבלת צדק |
| \(\nu\) | a mission; it counts as job \(\kappa(\nu)\) |
| \((O, o)\) | ordered open seats, \(o \in O\) |
| \(A\) | finished assignments that stay |
| \(\tau_m\) | status timestamp of \(m\), or absent |
| \(H_m\) | the three calendar days of \(\tau_m\) |
| \(\sigma_m(\delta)\) | status of \(m\) on day \(\delta\) |
| \(\eta_m(\delta)\) | clock hour of \(m\) on day \(\delta\), an integer \(0\)–\(23\) |
| \(\pi_m\) | presence of \(m\): the times \(m\) is in miluim |
| \(m_{count}(\kappa)\) | assignments of \(m\) that count as job \(\kappa\) |
| \(M_\kappa\) | members in miluim who can do job \(\kappa\) |
| \(\mu_\kappa\) | mean of \(m_{count}(\kappa)\) over \(M_\kappa\) |
| \(m_{gap}(\kappa)\) | gap \(m_{count}(\kappa) - \mu_\kappa\) |
| \(m_{weight}\) | weight of \(m\); a run uses `DEFAULT_ASSIGNMENT_WEIGHT` (\(1\)) |
| \(m_{rank}\) | rank level of \(m\) |
| \(m_{qualifications}, \nu_{qualifications}\) | qualifications of \(m\) and of \(\nu\) |
| \(m_{spans}\) | occupied spans of \(m\) |
| \(m_{name}, m_{id}\) | name and id of \(m\) |
| \(\|\nu\|\) | headcount of \(\nu\), and the number of seats on \(\nu\) |
| \(\beta_o\) | rest flag of \(o\); on when the mission requires a break |
| \(R\) | rest length, `HOURS_AFTER_ASSIGNMENT` (\(8\) hours) |
| \(\rho(o)\) | time span of \(o\), or absent |
| \(\varepsilon(m, o)\) | \(m\) may take \(o\) |
| \(\bot\) | absent value |

Dates and clocks compare in written order. A span is half-open: shared endpoints do not overlap. Calendar days follow the local date, the same date the rest of the app uses.

## Status horizon

\(\tau_m\) is the stored `status_timestamp`. When it is absent, \(H_m = \emptyset\) and \(m\) is not scheduled.

Otherwise \(H_m = \{ \delta_0, \delta_1, \delta_2 \}\), where \(\delta_0\) is the calendar date of \(\tau_m\), \(\delta_1\) is the next day, and \(\delta_2\) is the day after that. The clock time inside \(\tau_m\) only chooses \(\delta_0\). It does not cut the day.

| Day | Stored status | Stored hour |
| --- | --- | --- |
| \(\delta_0\) | `status`: home, miluim, go, or return | `status_hours`, used only for go and return |
| \(\delta_1\) | `status_tomorrow`: home, miluim, go, or return | `status_tomorrow_hours`, used only for go and return |
| \(\delta_2\) | `status_day_after_tomorrow`: home, miluim, go, or return | `status_day_after_tomorrow_hours`, used only for go and return |

The run’s days are \(H = \bigcup_m H_m\). A seat is opened only when its day is in \(H\). Mission days outside \(H\) stay as they are.

## Presence

\(m\) is in miluim only inside \(\pi_m\). \(\pi_m\) is the union of one interval per day in \(H_m\):

| \(\sigma_m(\delta)\) | Presence on \(\delta\) |
| --- | --- |
| home | empty |
| miluim | from midnight of \(\delta\) until the next midnight |
| go | from \(\eta_m(\delta)\!:\!00\) until the next midnight. The member goes to miluim at that hour |
| return | from midnight of \(\delta\) until \(\eta_m(\delta)\!:\!00\). The member comes back from miluim at that hour |

An hour of \(0\) on go is the whole day. An hour of \(0\) on return is empty. Home and miluim ignore the stored hour.

\(m\) is in miluim for the run when \(\pi_m\) is non-empty. A member who is home on all three days is not scheduled and is outside every \(M_\kappa\).

A shift that starts inside \(\pi_m\) may continue past the midnight that ends \(H_m\). The hours after that midnight stay inside presence for that shift.

## Sets

\(m\) enters \(M\) when \(m_{rank}\) is defined and \(\tau_m\) is present. \(m_{rank}\) is the catalog level of the rank name.

\[
\|\nu\| = \max(0, \lfloor \text{stored headcount of } \nu \rfloor)
\]

A seat is the triple \((\nu, \delta, s)\) with \(s \in \{0, \ldots, \|\nu\| - 1\}\) and \(\delta\) a scheduled day of \(\nu\) that also lies in \(H\). \(O\) holds every such seat whose triple is outside \(A\).

\(m\) can do mission \(\nu\) when both rank bounds exist, the minimum is at most the maximum, and

\[
rank^- \le m_{rank} \le rank^+,
\qquad
\nu_{qualifications} \subseteq m_{qualifications}.
\]

\(m\) can do job \(\kappa\) when \(m\) can do some mission that counts as \(\kappa\).

\[
M_\kappa = \{ m \in M \mid \pi_m \neq \emptyset \text{ and } m \text{ can do } \kappa \}
\]

Order on \(O\): fewer members who pass \(\varepsilon\) against \(A\) alone, then earlier day, then earlier start clock, then Hebrew mission name (`HEBREW_COLLATION`), then smaller \(s\). Scarce seats go first so a member who is one of the few who can do a job is still free for that job, and that job’s counts can stay near its mean.

## Time

\(\rho(o) = [a, b)\). \(a\) is the instant of \((\delta, \text{start})\). \(b\) is the instant of \((\delta, \text{end})\). When that end is at or before the start, \(b\) moves one day later, using `MINUTES_IN_A_DAY`. An invalid clock makes \(\rho(o) = \bot\).

\[
[x, y) \text{ meets } [a, b) \iff x < b \;\wedge\; a < y
\]

\[
e^- = \max\{ y \mid [x, y) \in m_{spans},\; y \le a \}
\qquad
e^+ = \min\{ x \mid [x, y) \in m_{spans},\; x \ge b \}
\]

\(e^-\) or \(e^+\) may be \(\bot\).

The whole span must lie inside presence:

\[
\rho(o) \subseteq \pi_m.
\]

A shift that crosses midnight is inside presence only when both days cover their part of the span. A shift that starts inside presence may continue past the last midnight of \(H_m\).

## Eligibility

\(\varepsilon(m, o)\) holds when every clause below holds. \(o\) belongs to mission \(\nu\) on day \(\delta\) and counts as job \(\kappa(\nu)\).

**Span.** \(\rho(o) = [a, b) \neq \bot\), no span in \(m_{spans}\) meets it, and \(\rho(o) \subseteq \pi_m\).

**Day.** \(\delta \in H_m\).

**Rank and qualifications.** \(m\) can do \(\nu\).

**Rest.** Applied when \(\beta_o\) is on. With \(\rho(o) = [a, b)\) and \(R =\) `HOURS_AFTER_ASSIGNMENT`,

\[
e^- = \bot \;\text{ or }\; a \ge e^- + R,
\qquad
e^+ = \bot \;\text{ or }\; e^+ \ge b + R.
\]

## Fairness

Each finished row in \(A\) raises \(m_{count}(\kappa)\) for the job that row’s mission counts as, before the first open seat. When the row’s span exists, it is added to \(m_{spans}\).

\[
\mu_\kappa =
\begin{cases}
0 & |M_\kappa| = 0 \\[4pt]
\dfrac{1}{|M_\kappa|}\displaystyle\sum_{m \in M_\kappa} m_{count}(\kappa) & \text{otherwise}
\end{cases}
\qquad
m_{gap}(\kappa) = m_{count}(\kappa) - \mu_\kappa
\]

\(\mu_\kappa\) uses every member who is in miluim and can do \(\kappa\), including members who cannot take the current seat. Members at home, and members who cannot do \(\kappa\), stay on טבלת צדק and stay out of \(\mu_\kappa\).

The run fills a seat whenever \(E\) is non-empty. Fairness chooses who receives it: the member furthest below \(\mu_\kappa\). When those gaps match, the member whose rest gap to the neighboring missions is closest to \(R\) is chosen.

For eligible set \(E\),

\[
m^\star = \operatorname{lexmin}_{m \in E}\big( m_{gap}(\kappa),\; d(m, o),\; -m_{weight},\; m_{name} \big).
\]

\(d(m, o)\) is the distance from each neighboring gap to \(R\). A member with no neighboring mission has distance \(0\).

\(m_{name}\) uses `HEBREW_COLLATION`. On one choice \(\mu_\kappa\) is fixed, so

\[
m_{gap}(\kappa) < m'_{gap}(\kappa) \iff m_{count}(\kappa) < m'_{count}(\kappa).
\]

After \(m^\star\) takes \(o\),

\[
m^\star_{count}(\kappa) \leftarrow m^\star_{count}(\kappa) + 1,
\qquad
m^\star_{spans} \leftarrow m^\star_{spans} \cup \{\rho(o)\}.
\]

The next seat sees the new \(\mu_\kappa\). \(m_{weight}\) breaks a tie among members of the same gap and rest distance and does not pull a member ahead of someone further below the mean. After that pass, an empty seat is filled when a member can take it. If none can, a generated assignment is released, the empty seat is filled, and the released seat is filled again when someone can take it. The move stays only when both seats end filled.

## Algorithm

```
S(users, missions, ranks, A):
    M ← { m in users | m_rank is defined and τ_m is present }
    for each m in M:
        H_m ← the three calendar days from τ_m
        π_m ← presence from σ_m and, for go and return, η_m
    H ← union of H_m
    O ← seats (ν, δ, s) outside A, with δ in H and s < ‖ν‖
    for each row in A whose member is in M:
        κ ← job that row counts as
        m_count(κ) ← m_count(κ) + 1
        if its span exists: m_spans ← m_spans ∪ {span}
    sort O by scarcity against A, then by day, start, Hebrew mission name, slot
    X ← ∅
    for o in O:
        κ ← κ(ν) of o
        E ← { m in M_κ | ε(m, o) }
        if E = ∅: leave o empty
        else:
            m ← lexmin over E of (m_gap(κ), d(m, o), −m_weight, m_name)
            m_count(κ) ← m_count(κ) + 1
            m_spans ← m_spans ∪ {ρ(o)}
            X ← X ∪ {(m, o)}
    for each empty o:
        fill o when a member can take it
        otherwise move a generated assignment when o can be filled and the released seat can be filled again
    return X
```

\(X\) is the new assignments. Rows in \(A\) stay in place. Days outside \(H\) are not filled by this run.
