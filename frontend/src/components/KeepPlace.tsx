import { Component, createRef, type ReactNode } from "react";

interface Anchor {
  row: Element;
  top: number;
}

/**
 * Keeps the list row being read where it is on the screen when rows are added or removed above it.
 * A class, because only a class can measure the page just before it changes.
 */
export class KeepPlace extends Component<{ children: ReactNode }> {
  private readonly box = createRef<HTMLDivElement>();

  getSnapshotBeforeUpdate(): Anchor | null {
    const rows = [...(this.box.current?.querySelectorAll("li") ?? [])];
    const top = (row: Element) => row.getBoundingClientRect().top;
    const isVisible = (row: Element) => top(row) >= 0 && top(row) < window.innerHeight;
    const focused = rows.find((row) => row.contains(document.activeElement) && isVisible(row));
    // Someone still above the list should see new rows appear at its start.
    const row = focused ?? (rows.length && top(rows[0]) < 0 ? rows.find(isVisible) : undefined);
    return row ? { row, top: top(row) } : null;
  }

  componentDidUpdate(_props: unknown, _state: unknown, anchor: Anchor | null) {
    if (!anchor?.row.isConnected) return;
    const moved = anchor.row.getBoundingClientRect().top - anchor.top;
    if (moved) window.scrollBy(0, moved);
  }

  render() {
    // The browser's own version of this would move the page a second time.
    return (
      <div ref={this.box} style={{ overflowAnchor: "none" }}>
        {this.props.children}
      </div>
    );
  }
}
