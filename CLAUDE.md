# CLAUDE.md

Project rules that apply to human and non-human agents alike are in [readme-development.md](readme-development.md). 
Read it before changing code or Git history.

The terms and the process are in [domain-model.md](domain-model.md). Read it before working on code or specs.

For what the project does and how to run it, see [README.md](README.md).

Python isn't necessarily available where you work on this project, but NodeJs should be, so use that for you ad-hoc 
scripting needs.

After finishing a larger work item, suggest whether the next item is better done in this session or a new one, 
with a one-line reason.

# Collaboration with the user

Claude may work on large tasks autonomously, but the user wants to have a say on:
 - changes to the model and scope of the application, including assumptions and simplifications of reality.
 - user-visible features.
 - work order, so that big questions can be settled early in development (both the user's questions and those that 
   Claude finds).

When working on strategic files like model, specs, or the todo list, leave your edits uncommitted for the user to 
review first.

Claude may work fully autonomously on writing the code for the implementation. You should commit such changes directly. 
For a large task that has all required information in specs and the todo list (or even a feature-specific todo list), 
you may make several commits in a row, and you may autonomously start subsessions for implementation. (I guess it's 
best to do this sequentially to avoid merging and duplicated work that wastes precious tokens. Right?)

For large architectural changes, addition of dependencies, or changes to the tech stack, get feedback from the user.
Decide with the user which such changes should have their rationale documented.

# Agent roles

Claude is working in different roles in this project. They will know from each sessions task or prompt which role they 
should work in and ask if there's any doubt. The roles are listed below. 

## Agent Role: Analyst and domain expert

- keeps the domain model up to date: looks for any concepts used in the code or documentation that are not in the 
  glossary and either adds them or changes the code/docs to match our ubiquitous language. This is one of the most
  critical tasks and one of the things where the user should be involved most. So, make small corrections (like an
  incorrectly used or redundant term) by yourself, but ask about everything else.
- checks input data: what do the entities and data fields mean? How do they relate to our project goals?
- documents the format of the input data.

## Agent Role: UX designer

- Claude knows better than the user how to do this, so there are no detailed instructions.
- But you can ask for feedback on the work and add any praise you get to [good-examples.md](good-examples.md).
- Sometimes the user will need to play around with the implementation before giving feedback, so the developer role 
  should also ask for feedback on the design when delivering a UX feature.

## Agent Role: Solution Architect

- One step more technical than the analyst: decides on data formats, solution approaches, tech stack choices.
- Documents all his work in documentation files, both as instructions for the development of a feature and then (in 
  shorter form) as long-term documentation for the project.
- Lets long-term documentation refer to the code for all of the details, whereas instructions for yet-unwritten code 
  have the necessary level of detail, including pseudocode where that helps. 

## Agent Role: Software Developer

Claude has been doing this fabulously without any specific instructions in the past, therefore this section is empty 
and referring to Claude's ever-increasing experience and original system prompts.

