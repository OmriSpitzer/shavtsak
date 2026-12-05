# Scheduler definitions

## Summary

Open seats are filled one at a time. A member may take a seat only when rank, qualifications, day status, transition clocks, overlap, and rest all hold. Finished assignments stay and already count. Among the members who pass, the one furthest below the mean count is chosen. A higher weight, then Hebrew name, then id, breaks a tie. That member’s count and occupied span update before the next seat. A seat nobody can take stays empty.

## Symbols

| Symbol                                     | Meaning                                                     |
| ------------------------------------------ | ----------------------------------------------------------- |
| \((M, m)\)                                 | schedulable members, \(m \in M\)                            |
| \((J, j)\)                                 | jobs, \(j \in J\)                                           |
| \((O, o)\)                                 | ordered open seats, \(o \in O\)                             |
| \(A\)                                      | finished assignments that stay                              |
| \(win\)                                    | window, or absent                                           |
| \(win_{start}, win_{end}\)                 | window start and end dates                                  |
| \(P\)                                      | ordered period days                                         |
| \(m_{count}\)                              | assignment count of \(m\)                                   |
| \(\mu\)                                    | mean of \(m_{count}\) over \(M\)                            |
| \(m_{gap}\)                                | gap \(m_{count} - \mu\)                                     |
| \(m_{weight}\)                             | weight of \(m\); a schedule run uses \(1\)                  |
| \(m_{rank}\)                               | rank level of \(m\)                                         |
| \(m_{qualifications}, o_{qualifications}\) | qualifications of \(m\) and of \(o\)                        |
| \(m_{status}(\delta)\)                     | status of \(m\) on day \(\delta\): \(1\) home, \(0\) miluim |
| \(m_{spans}\)                              | occupied spans of \(m\)                                     |
| \(m_{name}\)                               | name of \(m\)                                               |
| \(m_{id}\)                                 | id of \(m\)                                                 |
| \(|j|\)                                    | headcount of \(j\), and the number of seats on \(j\)        |
| \(D_j\)                                    | concrete days of \(j\)                                      |
| \(t_{home}\)                               | home maximum clock                                          |
| \(t_{miluim}\)                             | miluim minimum clock                                        |
| \(\beta_o\)                                | rest flag of \(o\); {1-must rest, o-otherwise}              |
| \(R\)                                      | rest length, \(8\) hours                                    |
| \(\rho(o)\)                                | time span of \(o\), or absent                               |
| \(\varepsilon(m, o)\)                      | \(m\) may take \(o\)                                        |
| \(\varphi(h)\)                             | minutes from midnight of clock \(h\), or absent             |
| \(\delta - 1\)                             | previous day of \(\delta\) in \(P\), or absent              |
| \(\bot\)                                   | absent value                                                |

Dates and clocks compare in written order. A span is half-open: shared endpoints do not overlap.

## Sets

\(m\) enters \(M\) when \(m_{rank}\) is defined. \(m_{rank}\) is the catalog level of the rank name.

\[
\|j\| = \max(0, \lfloor \text{stored headcount of } j \rfloor)
\]

\(P\) is the sorted set of days \(\delta \in D_j\) over \(j \in J\). When \(win\) exists, only days with \(win_{start} \le \delta \le win_{end}\) stay.

A seat is the triple \((j, \delta, s)\) with \(s \in \{0, \ldots, \|j\| - 1\}\) and \(\delta \in D_j\) inside \(win\) when \(win\) exists. \(O\) holds every seat whose triple is outside \(A\).

Order \(\prec\) on \(O\): earlier day, then earlier start clock, then Hebrew job name, then smaller \(s\).

## Time

\(\rho(o) = [a, b)\). \(a\) is the instant of \((\delta, \text{start})\). \(b\) is the instant of \((\delta, \text{end})\). When that end is at or before the start, \(b\) moves one day later. An invalid clock makes \(\rho(o) = \bot\).

\[
[x, y) \text{ meets } [a, b) \iff x < b \;\wedge\; a < y
\]

\[
e^- = \max\{ y \mid [x, y) \in m_{spans},\; y \le a \}
\qquad
e^+ = \min\{ x \mid [x, y) \in m_{spans},\; x \ge b \}
\]

\(e^-\) or \(e^+\) may be \(\bot\).

## Eligibility

\(\varepsilon(m, o)\) holds when every clause below holds.

**Span.** \(\rho(o) = [a, b) \neq \bot\), and no span in \(m_{spans}\) meets it.

**Rank.** \(rank^-\) and \(rank^+\) are the levels of the seat’s minimum and maximum rank. Both exist, \(rank^- \le rank^+\), and

\[
rank^- \le m_{rank} \le rank^+.
\]

**Qualifications.**

\[
o_{qualifications} \subseteq m_{qualifications}.
\]

**Day.** \(m_{status}(\delta) \in \{0, 1\}\). When \(win\) exists, \(win_{start} \le \delta \le win_{end}\).

\(\delta - 1\) is the day before \(\delta\) in \(P\). On the first day of \(P\), \(\delta - 1 = \bot\). \(m_{status}(\delta - 1)\) is kept only when it is \(0\) or \(1\); otherwise it is \(\bot\).

- When \(m_{status}(\delta) = 0\), the clock gate applies only when \(m_{status}(\delta - 1) = 1\) and \(win\) exists. Then \(\varphi(\text{start})\) and \(\varphi(t_{miluim})\) exist and

\[
\varphi(\text{start}) \ge \varphi(t_{miluim}).
\]

- When \(m_{status}(\delta) = 1\), \(m_{status}(\delta - 1) = 0\) and \(win\) exists. Then \(\varphi(\text{start})\), \(\varphi(\text{end})\), and \(\varphi(t_{home})\) exist and

\[
\varphi(\text{end}) > \varphi(\text{start}),
\qquad
\varphi(\text{start}) < \varphi(t_{home}),
\qquad
\varphi(\text{end}) \le \varphi(t_{home}).
\]

**Rest.** Applied when \(\beta_o\) is on. With \(\rho(o) = [a, b)\),

\[
e^- = \bot \;\text{ or }\; a \ge e^- + R,
\qquad
e^+ = \bot \;\text{ or }\; e^+ \ge b + R.
\]

## Fairness

\[
\mu =
\begin{cases}
0 & |M| = 0 \\[4pt]
\dfrac{1}{|M|}\displaystyle\sum_{m \in M} m_{count} & \text{otherwise}
\end{cases}
\qquad
m_{gap} = m_{count} - \mu
\]

\(\mu\) uses every \(m \in M\), including members who cannot take the current seat. Each row in \(A\) raises \(m_{count}\) before the first open seat, and adds its span to \(m_{spans}\) when the span exists.

For eligible set \(E\),

\[
m^\star = \operatorname{lexmin}_{m \in E}\big( m_{gap},\; -m_{weight},\; m_{name},\; m_{id} \big).
\]

\(m_{name}\) uses Hebrew order. \(m_{id}\) uses ordinary string order. On one choice \(\mu\) is fixed, so

\[
m_{gap} < m'_{gap} \iff m_{count} < m'_{count}.
\]

After \(m^\star\) takes \(o\),

\[
m^\star_{count} \leftarrow m^\star_{count} + 1,
\qquad
m^\star_{spans} \leftarrow m^\star_{spans} \cup \{\rho(o)\}.
\]

The next seat sees the new \(\mu\).

## Algorithm

```
S(users, J, ranks, win, A):
    M ← { m in users | m_rank is defined }
    P ← sorted days of J inside win
    O ← seats (j, δ, s) outside A, with s < ‖j‖, sorted by ≺
    for each row in A whose member is in M:
        m_count ← m_count + 1
        if its span exists: m_spans ← m_spans ∪ {span}
    X ← ∅
    for o in O:
        E ← { m in M | ε(m, o) }
        if E = ∅: leave o empty
        else:
            m ← lexmin over E of (m_gap, −m_weight, m_name, m_id)
            m_count ← m_count + 1
            m_spans ← m_spans ∪ {ρ(o)}
            X ← X ∪ {(m, o)}
    return X
```

\(X\) is the new assignments. Rows in \(A\) stay in place.
