import type { LineSectionDetails, SectionTrack, Tunnel } from '@streckenauslastung/domain'
import type { ComponentChildren } from 'preact'
import type { Infrastructure } from '../data/model.ts'
import { formatGradient, formatRadius, formatValue, MISSING } from '../infrastructure/format.ts'
import type { Viewer } from '../state.ts'

/** What the codes mean, see `rinf-glossary.html`. */
const DIRECTIONS: Record<string, string> = {
  N: 'N (with the kilometres)',
  O: 'O (against the kilometres)',
  B: 'B (both)',
}

/** All attributes of the selected line section and its tracks. */
export function SidePanel({ viewer, infrastructure }: { viewer: Viewer; infrastructure: Infrastructure }) {
  const index = viewer.selectedSection.value
  if (index === null) return null
  const { points, sections } = infrastructure
  const section = sections[index]
  const details = viewer.details.value
  const nameOf = (point: number) => `${points[point].opName} (${points[point].opType}, ${points[point].id})`
  return (
    <aside class="side-panel" aria-label="Selected line section">
      <button type="button" class="close" aria-label="Close" onClick={() => viewer.clear()}>
        ×
      </button>
      <h2>Line {section.lineId}</h2>
      <p>
        {points[section.start].opName} – {points[section.end].opName}
      </p>
      <dl>
        <Attribute name="ID">{section.id}</Attribute>
        <Attribute name="Start">{nameOf(section.start)}</Attribute>
        <Attribute name="End">{nameOf(section.end)}</Attribute>
        <Attribute name="Length">{formatValue(section.lengthOfSectionOfLine, 'km')}</Attribute>
      </dl>
      {details?.status === 'loading' && <p>Loading the details…</p>}
      {details?.status === 'failed' && (
        <p class="error" role="alert">
          The details can't be shown: {details.message}
        </p>
      )}
      {details?.status === 'loaded' && <Details details={details.content[section.id]} />}
    </aside>
  )
}

function Details({ details }: { details: LineSectionDetails | undefined }) {
  if (!details) return <p class="error">The data has no details of this line section.</p>
  return (
    <>
      <dl>
        <Attribute name="From km">{formatValue(details.startKm)}</Attribute>
        <Attribute name="To km">{formatValue(details.endKm)}</Attribute>
        <Attribute name="Nature">{formatValue(details.solNature)}</Attribute>
      </dl>
      {details.tracks.map((track, i) => (
        <section key={track.id}>
          <h3>
            Track {i + 1} of {details.tracks.length}
          </h3>
          <Track track={track} />
        </section>
      ))}
    </>
  )
}

function Track({ track }: { track: SectionTrack }) {
  const { trackDirection, gradientProfile, tunnels } = track
  return (
    <dl>
      <Attribute name="ID">{track.id}</Attribute>
      <Attribute name="Direction">
        {formatValue(trackDirection && (DIRECTIONS[trackDirection] ?? trackDirection))}
      </Attribute>
      <Attribute name="Maximum speed">{formatValue(track.maximumPermittedSpeed, 'km/h')}</Attribute>
      <Attribute name="Smallest radius">{formatRadius(track.minimumHorizontalRadius)}</Attribute>
      <Attribute name="Maximum braking distance">{formatValue(track.maximumBrakingDistance, 'm')}</Attribute>
      <Attribute name="Electrification">{formatValue(track.contactLineSystemType)}</Attribute>
      <Attribute name="Line category">{formatValue(track.lineCategory)}</Attribute>
      <Attribute name="Train protection">{formatValue(track.protectionLegacySystem)}</Attribute>
      <Attribute name="ETCS level">{formatValue(track.etcsLevelType)}</Attribute>
      <Attribute name="Gradients">
        {gradientProfile ? <List items={gradientProfile.map(formatGradient)} /> : MISSING}
      </Attribute>
      <Attribute name="Tunnels">
        {tunnels.length > 0 ? tunnels.map((tunnel) => <TunnelAttributes key={tunnel.id} tunnel={tunnel} />) : MISSING}
      </Attribute>
    </dl>
  )
}

function TunnelAttributes({ tunnel }: { tunnel: Tunnel }) {
  return (
    <div class="tunnel">
      <strong>{formatValue(tunnel.tunnelIdentification)}</strong>
      <List
        items={[
          `ID: ${tunnel.id}`,
          `km ${formatValue(tunnel.startKm)} to ${formatValue(tunnel.endKm)}`,
          `Length: ${formatValue(tunnel.lengthOfTunnel, 'm')}`,
          `Cross section: ${formatValue(tunnel.crossSectionArea, 'm²')}`,
          `Emergency plan: ${formatValue(tunnel.hasEmergencyPlan)}`,
          `Fire category: ${formatValue(tunnel.rollingStockFireCategory)}`,
        ]}
      />
    </div>
  )
}

function List({ items }: { items: string[] }) {
  return (
    <ul>
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  )
}

function Attribute({ name, children }: { name: string; children: ComponentChildren }) {
  return (
    <>
      <dt>{name}</dt>
      <dd>{children}</dd>
    </>
  )
}
