
Task Lifecycle Models
---------------------

Every **ASE** *task* carries an optional `Status` frontmatter key, stating its current *lifecycle
state*. The `Status` key is the *attribute*; its value is always one of the *states* of the task
lifecycle model. When `Status` is absent, the task is in the *default* state of the selected task
lifecycle model.

The lifecycle model is a *state machine*. Whoever sets the `Status` frontmatter key *MUST* only move
along one of the defined state transitions, whereby a *single* operation *MAY* traverse *several*
transitions at once if it performs the corresponding stages in one go.

**ASE** pre-defines three reusable task lifecycle models. The lifecycle model of the current project
is defined by <ase-project-task-lifecycle/>, with allowed values `solo` (default), `team`, and
`enterprise`.

### Solo Task Lifecycle Model (`solo`)

The 1+3 states and the transitions between them form the following state machine which realizes a
task management scheme based on just a single activity phase. It is intended for local use of a solo
developer.

```mermaid
stateDiagram-v2
    [*]          --> OPEN

    OPEN         --> SHELVED
    SHELVED      --> OPEN

    OPEN         --> CLOSED

    OPEN         --> CANCELLED
    SHELVED      --> CANCELLED

    CLOSED       --> [*]
    CANCELLED    --> [*]
```

```txt
      ●
      │
      ▼
┏━━━━━━━━━━━━┓      ┌────────────┐
┃    OPEN    ┃─────▶│  SHELVED   │
┃            ┃◀─────│            │
┗━━━━━━━━━━━━┛      └────────────┘
      │    │              │
      │    └──────────────┴───────────┐
      ▼                               │
┌────────────┐      ┌────────────┐    │
│   CLOSED   │      │ CANCELLED  │◀───┘
│            │      │            │
└────────────┘      └────────────┘
      │                   │
      ├───────────────────┘
      │
      ▼
      ◉
```

The 1 "activity" state expresses:

-   `OPEN`:      task is currently work in progress (idea to code-base).

The 3 "rest" states express:

-   `SHELVED`:   task was temporarily shelved into backlog.
-   `CLOSED`:    task was implemented and reached its intended outcome.
-   `CANCELLED`: task was cancelled at any time, because it failed, was called off, or became obsolete.

The *default* state is the "activity" state `OPEN`.

### Team Task Lifecycle Model (`team`)

The 2+4 states and the transitions between them form the following state machine which realizes a
task management scheme based on the two activity phases Planning and Implementation. It is intended
for distributed use by a small team of developers.

```mermaid
stateDiagram-v2
    [*]          --> PLANNING

    PLANNING     --> SHELVED
    SHELVED      --> PLANNING

    PLANNING     --> IMPLEMENTING
    IMPLEMENTING --> PLANNING
    IMPLEMENTING --> STALLED
    STALLED      --> IMPLEMENTING

    IMPLEMENTING --> IMPLEMENTED

    PLANNING     --> CANCELLED
    SHELVED      --> CANCELLED
    IMPLEMENTING --> CANCELLED
    STALLED      --> CANCELLED

    IMPLEMENTED  --> [*]
    CANCELLED    --> [*]
```

```txt
           ●
           │
           ▼
     ┏━━━━━━━━━━━━┓      ┌────────────┐
┌───▶┃  PLANNING  ┃─────▶│  SHELVED   │
│    ┃            ┃◀─────│            │
│    ┗━━━━━━━━━━━━┛      └────────────┘
│          │    │              │
│          │    └──────────────┴───────────┐
│          ▼                               │
│    ┏━━━━━━━━━━━━┓      ┌────────────┐    │
└────┃IMPLEMENTING┃─────▶│  STALLED   │    │
     ┃            ┃◀─────│            │    │
     ┗━━━━━━━━━━━━┛      └────────────┘    │
           │    │              │           │
           │    └──────────────┴───────────┤
           ▼                               │
     ┌────────────┐      ┌────────────┐    │
     │IMPLEMENTED │      │ CANCELLED  │◀───┘
     │            │      │            │
     └────────────┘      └────────────┘
           │                   │
           ├───────────────────┘
           │
           ▼
           ◉
```

The 2 "activity" states express:

-   `PLANNING`:     task is currently in change planning       (idea to plan).
-   `IMPLEMENTING`: task is currently in change implementation (plan to code-base).

The 4 "rest" states express:

-   `SHELVED`:      task was shelved during planning into backlog.
-   `STALLED`:      task was stalled during implementation by an impediment.
-   `IMPLEMENTED`:  task was implemented and reached its intended outcome.
-   `CANCELLED`:    task was cancelled at any time, because it failed, was called off, or became obsolete.

The *default* state is the "activity" state `PLANNING`.

### Enterprise Task Lifecycle Model (`enterprise`)

The 4+10 states and the transitions between them form the following state machine which realizes
a task management scheme based on the four activity phases Planning, Implementation, Qualification
and Integration. It is intended for distributed use by an enterprise where engineers and agents act
in a gated development pipeline.

```mermaid
stateDiagram-v2
    [*]          --> DRAFTED
    DRAFTED      --> SHELVED
    SHELVED      --> DRAFTED
    DRAFTED      --> PLANNING
    PLANNING     --> DRAFTED
    PLANNING     --> SHELVED

    PLANNING     --> PLANNED
    PLANNED      --> STALLED
    STALLED      --> PLANNED
    PLANNED      --> IMPLEMENTING
    IMPLEMENTING --> PLANNED
    IMPLEMENTING --> STALLED

    IMPLEMENTING --> IMPLEMENTED
    IMPLEMENTED  --> DECLINED
    DECLINED     --> IMPLEMENTED
    IMPLEMENTED  --> QUALIFYING
    QUALIFYING   --> IMPLEMENTED
    QUALIFYING   --> DECLINED

    QUALIFYING   --> QUALIFIED
    QUALIFIED    --> DEFERRED
    DEFERRED     --> QUALIFIED
    QUALIFIED    --> INTEGRATING
    INTEGRATING  --> QUALIFIED
    INTEGRATING  --> DEFERRED

    INTEGRATING  --> INTEGRATED

    IMPLEMENTING --> DRAFTED
    QUALIFYING   --> DRAFTED
    QUALIFYING   --> PLANNED
    INTEGRATING  --> DRAFTED
    INTEGRATING  --> PLANNED

    DRAFTED      --> CANCELLED
    SHELVED      --> CANCELLED
    PLANNING     --> CANCELLED
    PLANNED      --> CANCELLED
    STALLED      --> CANCELLED
    IMPLEMENTING --> CANCELLED
    IMPLEMENTED  --> CANCELLED
    DECLINED     --> CANCELLED
    QUALIFYING   --> CANCELLED
    QUALIFIED    --> CANCELLED
    DEFERRED     --> CANCELLED
    INTEGRATING  --> CANCELLED

    INTEGRATED   --> [*]
    CANCELLED    --> [*]
```

```txt
             ●
             │
             │     ┌──────────────────────────────┐
             ▼     │                              │
      ┌──────────────┐       ┌──────────────┐     │
┌────▶│   DRAFTED    │──────▶│   SHELVED    │─────┤
│     │              │◀──────│              │     │
│     └──────────────┘       └──────────────┘     │
│        │       ▲                  ▲             │
│        ▼       │                  │             │
│     ┏━━━━━━━━━━━━━━┓              │             │
│     ┃   PLANNING   ┃──────────────┘             │
│     ┃              ┃────────────────────────────┤
│     ┗━━━━━━━━━━━━━━┛                            │
│            │     ┌──────────────────────────────┤
│            ▼     │                              │
│     ┌──────────────┐       ┌──────────────┐     │
├────▶│   PLANNED    │──────▶│   STALLED    │─────┤
│     │              │◀──────│              │     │
│     └──────────────┘       └──────────────┘     │
│        │       ▲                  ▲             │
│        ▼       │                  │             │
│     ┏━━━━━━━━━━━━━━┓              │             │
├─────┃ IMPLEMENTING ┃──────────────┘             │
│     ┃              ┃────────────────────────────┤
│     ┗━━━━━━━━━━━━━━┛                            │
│            │     ┌──────────────────────────────┤
│            ▼     │                              │
│     ┌──────────────┐       ┌──────────────┐     │
│     │ IMPLEMENTED  │──────▶│   DECLINED   │─────┤
│     │              │◀──────│              │     │
│     └──────────────┘       └──────────────┘     │
│        │       ▲                  ▲             │
│        ▼       │                  │             │
│     ┏━━━━━━━━━━━━━━┓              │             │
├─────┃  QUALIFYING  ┃──────────────┘             │
│     ┃              ┃────────────────────────────┤
│     ┗━━━━━━━━━━━━━━┛                            │
│            │     ┌──────────────────────────────┤
│            ▼     │                              │
│     ┌──────────────┐       ┌──────────────┐     │
│     │  QUALIFIED   │──────▶│   DEFERRED   │─────┤
│     │              │◀──────│              │     │
│     └──────────────┘       └──────────────┘     │
│        │       ▲                  ▲             │
│        ▼       │                  │             │
│     ┏━━━━━━━━━━━━━━┓              │             │
└─────┃ INTEGRATING  ┃──────────────┘             │
      ┃              ┃────────────────────────────┤
      ┗━━━━━━━━━━━━━━┛                            │
             │                                    │
             ▼                                    │
      ┌──────────────┐       ┌──────────────┐     │
      │  INTEGRATED  │       │  CANCELLED   │◀────┘
      │              │       │              │
      └──────────────┘       └──────────────┘
             │                      │
             ├──────────────────────┘
             │
             ▼
             ◉
```

The 4 "activity" states express:

-   `PLANNING`:     task is currently in change planning       (idea to plan).
-   `IMPLEMENTING`: task is currently in change implementation (plan to change-set).
-   `QUALIFYING`:   task is currently in change qualification  (change-set to decision).
-   `INTEGRATING`:  task is currently in change integration    (change-set to code-base).

The 10 "rest" states express:

-   `DRAFTED`:      task is still provisional, incoherent and incomplete.
-   `SHELVED`:      task was shelved during planning into backlog.
-   `PLANNED`:      task is coherent and complete and ready for implementation.
-   `STALLED`:      task was stalled during implementation by an impediment.
-   `IMPLEMENTED`:  task is implemented and is ready for qualification.
-   `DECLINED`:     task was declined during qualification.
-   `QUALIFIED`:    task is qualified and ready for integration.
-   `DEFERRED`:     task was deferred during integration due to release decision.
-   `INTEGRATED`:   task is integrated and reached its intended outcome.
-   `CANCELLED`:    task was cancelled at any time, because it failed, was called off, or became obsolete.

The *default* state is the "rest" state `DRAFTED`.
