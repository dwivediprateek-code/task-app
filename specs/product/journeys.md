# Journeys

## J-1 First run
```mermaid
flowchart LR
A[Sign up] --> B[Ready, empty] --> C[Catch several thoughts] --> D[Sort them] --> E[Ready has tasks]
```
Empty Ready says "Add whatever is on your mind" and points to the box.

## J-2 Sort a loose end
```mermaid
flowchart TD
C[Card opens, words filled in] -->|Keep for later| L[Later]
C -->|Delete| T[Trash]
C -->|Already done| D[Done]
C -->|Who: me| P[Choose a place] --> O[Project and dates if wanted] --> F[File it] --> R[Ready]
C -->|Who: someone else| N[Type a name] --> O2[Project and due date if wanted] --> F2[File it] --> W[With others]
R --> X[Next card]
W --> X
L --> X
T --> X
D --> X
```

## J-3 Do something
```mermaid
flowchart LR
R[Ready] --> P[Open a place] --> K[Tick a task] --> X{Project now stuck?}
X -->|No| R
X -->|Yes| A[Ask for the next step] --> R
```

## J-4 Weekly reset
```mermaid
flowchart LR
S1[Loose ends] --> S2[Last and next week] --> S3[Stuck projects] --> S4[With others] --> S5[Later] --> F[Finished]
```
Stopping at any point saves the place for 7 days.

## J-5 Catch while offline
```mermaid
flowchart LR
O[Offline] --> C[Catch] --> W[Waiting to send] --> B[App open and connected] --> U[In Unsorted, once]
```

## J-6 Forgotten password
The person asks whoever runs the app, who runs a command and passes on a link that can set one new password within 1 hour. Choosing a new password there signs them in.
