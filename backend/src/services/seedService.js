import { EventRequirement } from '../models/EventRequirement.js';
import { Proposal } from '../models/Proposal.js';
import { BookingHistory } from '../models/BookingHistory.js';

const hoursFromNow = (hours) => new Date(Date.now() + hours * 60 * 60 * 1000);
const hoursAgo = (hours) => new Date(Date.now() - hours * 60 * 60 * 1000);

export async function resetAndSeedDatabase() {
  // Ensure indexes (including the partial unique index) are created before seeding.
  await Promise.all([
    EventRequirement.init(),
    Proposal.init(),
    BookingHistory.init(),
  ]);

  // Use collection-level deleteMany so BookingHistory's Mongoose mutation guard stays intact for runtime paths.
  await Promise.all([
    EventRequirement.collection.deleteMany({}),
    Proposal.collection.deleteMany({}),
    BookingHistory.collection.deleteMany({}),
  ]);

  // ---------------------------------------------------------------------------
  // Requirement 1: Standard self-serve eligible requirement (10 days away, 0/2 swaps)
  // ---------------------------------------------------------------------------
  const req1 = await EventRequirement.create({
    title: 'Annual Tech Summit Keynote & AV Production',
    category: 'Audio-Visual & Stage',
    city: 'Bengaluru',
    description:
      'Main-stage LED wall (24x12 ft), line-array PA system, 6 wireless lapel mics, and live broadcast mixing for 800 attendees.',
    clientName: 'Ananya Rao (NexaTech Events)',
    eventStartTime: hoursFromNow(24 * 10),
    status: 'BOOKED',
    reassignmentCount: 0,
    maxClientReassignments: 2,
    cutoffHours: 24,
  });

  const req1Proposals = await Proposal.insertMany([
    {
      requirementId: req1._id,
      professionalName: 'Vikramaditya Sound & Stage',
      professionalEmail: 'bookings@vikramadityaav.in',
      specialty: 'Line-Array Audio & 4K LED Walls',
      rating: 4.9,
      completedEvents: 64,
      quoteAmount: 145000,
      coverNote: 'Full L-Acoustics rig + dual NovaStar processors with 4-person FOH crew.',
      status: 'BOOKED',
      bookedAt: hoursAgo(48),
    },
    {
      requirementId: req1._id,
      professionalName: 'Lumina Live Productions',
      professionalEmail: 'ops@luminalive.in',
      specialty: 'Corporate Keynote AV & Stage Lighting',
      rating: 4.8,
      completedEvents: 51,
      quoteAmount: 152000,
      coverNote: 'Includes redundant backup switcher and confidence monitors on stage.',
      status: 'ACTIVE',
    },
    {
      requirementId: req1._id,
      professionalName: 'Apex Acoustic Engineering',
      professionalEmail: 'hello@apexacoustics.co.in',
      specialty: 'Concert Audio & Broadcast Feeds',
      rating: 4.7,
      completedEvents: 39,
      quoteAmount: 138000,
      coverNote: 'Clean multi-track recording and zero-latency wireless RF coordination.',
      status: 'ACTIVE',
    },
    {
      requirementId: req1._id,
      professionalName: 'EchoWave AV Collective',
      professionalEmail: 'dispatch@echowave.in',
      specialty: 'Turnkey Summit Production',
      rating: 4.9,
      completedEvents: 82,
      quoteAmount: 165000,
      coverNote: 'Includes stage riser carpentry, lighting truss, and show-caller.',
      status: 'ACTIVE',
    },
    {
      requirementId: req1._id,
      professionalName: 'StageCraft Pro Systems',
      professionalEmail: 'team@stagecraftpro.in',
      specialty: 'LED Backdrop & Conference Audio',
      rating: 4.6,
      completedEvents: 27,
      quoteAmount: 149000,
      coverNote: 'Available with same-day load-in and 2-hour rehearsal buffer.',
      status: 'ACTIVE',
    },
  ]);

  req1.bookedProposalId = req1Proposals[0]._id;
  await req1.save();

  await BookingHistory.insertMany([
    {
      requirementId: req1._id,
      sequence: 1,
      eventType: 'INITIAL_BOOKING',
      proposalId: req1Proposals[0]._id,
      professionalName: req1Proposals[0].professionalName,
      quoteAmount: req1Proposals[0].quoteAmount,
      reason: 'Selected top-rated AV vendor with L-Acoustics rig for main keynote hall.',
      actorRole: 'CLIENT',
      actorName: req1.clientName,
      occurredAt: hoursAgo(48),
    },
  ]);

  // ---------------------------------------------------------------------------
  // Requirement 2: Already at Client Reassignment Cap (2/2) + Full Audit Lineage
  // Covers all 4 statuses: ACTIVE, BOOKED, CANCELLED, REPLACED
  // ---------------------------------------------------------------------------
  const req2 = await EventRequirement.create({
    title: 'Royal Heritage Palace Sangeet & Floral Decor',
    category: 'Wedding Decor & Lighting',
    city: 'Jaipur',
    description:
      'Courtyard floral canopy, heritage arch lighting, acoustic stage draping, and custom lounge seating for 350 guests.',
    clientName: 'Kabir Malhotra (Malhotra Family)',
    eventStartTime: hoursFromNow(24 * 5),
    status: 'BOOKED',
    reassignmentCount: 2,
    maxClientReassignments: 2,
    cutoffHours: 24,
  });

  const req2Proposals = await Proposal.insertMany([
    {
      requirementId: req2._id,
      professionalName: 'Marigold & Mirror Designs',
      professionalEmail: 'studio@marigoldmirror.in',
      specialty: 'Traditional Rajasthani Floral Mandaps',
      rating: 4.8,
      completedEvents: 44,
      quoteAmount: 280000,
      coverNote: 'Fresh marigold & jasmine installations with hand-painted mirror panels.',
      status: 'CANCELLED',
      bookedAt: hoursAgo(120),
      cancelledAt: hoursAgo(72),
      cancellationReason:
        'Lead florist hospitalized; rigging team unable to meet palace load-in schedule.',
      cancelledByRole: 'CLIENT',
    },
    {
      requirementId: req2._id,
      professionalName: 'Rajputana Lumiere Studio',
      professionalEmail: 'events@rajputanalumiere.in',
      specialty: 'Palace Architectural Lighting & Draping',
      rating: 4.7,
      completedEvents: 36,
      quoteAmount: 310000,
      coverNote: 'Warm amber uplighting across courtyard arches with velvet lounge pods.',
      status: 'REPLACED',
      bookedAt: hoursAgo(72),
      replacedAt: hoursAgo(30),
    },
    {
      requirementId: req2._id,
      professionalName: 'Jaipur Couture Mandaps',
      professionalEmail: 'concierge@jaipurcouture.in',
      specialty: 'Bespoke Palace Decor & 360 Projection',
      rating: 4.9,
      completedEvents: 73,
      quoteAmount: 325000,
      coverNote: 'Full floral canopy plus 360-degree facade projection mapping crew.',
      status: 'BOOKED',
      bookedAt: hoursAgo(30),
    },
    {
      requirementId: req2._id,
      professionalName: 'Saffron Canopy Collective',
      professionalEmail: 'hello@saffroncanopy.in',
      specialty: 'Luxury Courtyard & Floral Styling',
      rating: 4.8,
      completedEvents: 48,
      quoteAmount: 295000,
      coverNote: 'Local Jaipur warehouse; 12-hour rapid setup turnaround.',
      status: 'ACTIVE',
    },
    {
      requirementId: req2._id,
      professionalName: 'Amber Dusk Decorators',
      professionalEmail: 'ops@amberdusk.in',
      specialty: 'Heritage Wedding Scenography',
      rating: 4.9,
      completedEvents: 59,
      quoteAmount: 340000,
      coverNote: 'Dedicated structural engineer and weather-proof lounge canopies.',
      status: 'ACTIVE',
    },
    {
      requirementId: req2._id,
      professionalName: 'Virasat Event Styling',
      professionalEmail: 'bookings@virasatstyling.in',
      specialty: 'Artisanal Marigold & Brass Decor',
      rating: 4.6,
      completedEvents: 31,
      quoteAmount: 270000,
      coverNote: 'Sustainable zero-plastic floral rigging and vintage brass lanterns.',
      status: 'ACTIVE',
    },
  ]);

  req2.bookedProposalId = req2Proposals[2]._id;
  await req2.save();

  await BookingHistory.insertMany([
    {
      requirementId: req2._id,
      sequence: 1,
      eventType: 'INITIAL_BOOKING',
      proposalId: req2Proposals[0]._id,
      professionalName: req2Proposals[0].professionalName,
      quoteAmount: req2Proposals[0].quoteAmount,
      reason: 'Initial client selection for heritage floral theme.',
      actorRole: 'CLIENT',
      actorName: req2.clientName,
      occurredAt: hoursAgo(120),
    },
    {
      requirementId: req2._id,
      sequence: 2,
      eventType: 'CANCELLED',
      proposalId: req2Proposals[0]._id,
      professionalName: req2Proposals[0].professionalName,
      quoteAmount: req2Proposals[0].quoteAmount,
      reason: 'Lead florist hospitalized; rigging team unable to meet palace load-in schedule.',
      relatedProposalId: req2Proposals[1]._id,
      relatedProfessionalName: req2Proposals[1].professionalName,
      actorRole: 'CLIENT',
      actorName: req2.clientName,
      occurredAt: hoursAgo(72),
    },
    {
      requirementId: req2._id,
      sequence: 3,
      eventType: 'REASSIGNED',
      proposalId: req2Proposals[1]._id,
      professionalName: req2Proposals[1].professionalName,
      quoteAmount: req2Proposals[1].quoteAmount,
      reason: 'Reassigned from remaining active proposals after primary florist medical cancellation.',
      relatedProposalId: req2Proposals[0]._id,
      relatedProfessionalName: req2Proposals[0].professionalName,
      actorRole: 'CLIENT',
      actorName: req2.clientName,
      occurredAt: hoursAgo(72),
    },
    {
      requirementId: req2._id,
      sequence: 4,
      eventType: 'REPLACED',
      proposalId: req2Proposals[1]._id,
      professionalName: req2Proposals[1].professionalName,
      quoteAmount: req2Proposals[1].quoteAmount,
      reason: 'Client requested upgrade to full 360 facade projection package; prior vendor lacked rigging crew.',
      relatedProposalId: req2Proposals[2]._id,
      relatedProfessionalName: req2Proposals[2].professionalName,
      actorRole: 'CLIENT',
      actorName: req2.clientName,
      occurredAt: hoursAgo(30),
    },
    {
      requirementId: req2._id,
      sequence: 5,
      eventType: 'REASSIGNED',
      proposalId: req2Proposals[2]._id,
      professionalName: req2Proposals[2].professionalName,
      quoteAmount: req2Proposals[2].quoteAmount,
      reason: 'Upgraded to Jaipur Couture Mandaps with 360 facade projection capability.',
      relatedProposalId: req2Proposals[1]._id,
      relatedProfessionalName: req2Proposals[1].professionalName,
      actorRole: 'CLIENT',
      actorName: req2.clientName,
      occurredAt: hoursAgo(30),
    },
  ]);

  // ---------------------------------------------------------------------------
  // Requirement 3: Inside 24-hour Last-Minute Cutoff Window (10 hours away)
  // Blocks CLIENT self-serve (403); requires ADMIN escalation override
  // ---------------------------------------------------------------------------
  const req3 = await EventRequirement.create({
    title: 'Fintech CXO Dinner & Ambient Quartet',
    category: 'Hospitality & Live Music',
    city: 'Mumbai',
    description:
      '4-piece acoustic jazz & string quartet for private executive dinner at Taj Colaba (2 sets of 45 minutes).',
    clientName: 'Rohan Deshmukh (FinEdge India)',
    eventStartTime: hoursFromNow(10),
    status: 'BOOKED',
    reassignmentCount: 0,
    maxClientReassignments: 2,
    cutoffHours: 24,
  });

  const req3Proposals = await Proposal.insertMany([
    {
      requirementId: req3._id,
      professionalName: 'Velvet Note Ensemble',
      professionalEmail: 'play@velvetnote.in',
      specialty: 'Executive Jazz & Strings Quartet',
      rating: 4.9,
      completedEvents: 55,
      quoteAmount: 95000,
      coverNote: 'Black-tie 4-piece ensemble with compact Bose L1 acoustic amplification.',
      status: 'BOOKED',
      bookedAt: hoursAgo(36),
    },
    {
      requirementId: req3._id,
      professionalName: 'Marine Drive Jazz Collective',
      professionalEmail: 'bookings@marinedrivejazz.in',
      specialty: 'Contemporary Lounge Jazz',
      rating: 4.8,
      completedEvents: 42,
      quoteAmount: 105000,
      coverNote: 'Mumbai-based quartet available on short-notice standby within 3 hours.',
      status: 'ACTIVE',
    },
    {
      requirementId: req3._id,
      professionalName: 'Colaba Chamber Strings',
      professionalEmail: 'contact@colabastrings.in',
      specialty: 'Classical & Neo-Classical Strings',
      rating: 4.7,
      completedEvents: 29,
      quoteAmount: 92000,
      coverNote: 'Acoustic violin, viola, cello & flute quartet; zero PA required.',
      status: 'ACTIVE',
    },
    {
      requirementId: req3._id,
      professionalName: 'Bandra Acoustic Lounge',
      professionalEmail: 'hello@bandralounge.in',
      specialty: 'Ambient Saxophone & Guitar Quartet',
      rating: 4.6,
      completedEvents: 23,
      quoteAmount: 88000,
      coverNote: 'Subtle dining-volume background repertoire tailored for CXO networking.',
      status: 'ACTIVE',
    },
    {
      requirementId: req3._id,
      professionalName: 'Nocturne Harp & Cello',
      professionalEmail: 'bookings@nocturneharp.in',
      specialty: 'Luxury Harp & Cello Duo',
      rating: 4.9,
      completedEvents: 38,
      quoteAmount: 112000,
      coverNote: 'Bespoke acoustic chamber repertoire.',
      status: 'CANCELLED',
      cancelledAt: hoursAgo(40),
      cancellationReason: 'Ensemble double-booked on private charter in Goa prior to finalization.',
      cancelledByRole: 'ADMIN',
    },
  ]);

  req3.bookedProposalId = req3Proposals[0]._id;
  await req3.save();

  await BookingHistory.insertMany([
    {
      requirementId: req3._id,
      sequence: 1,
      eventType: 'INITIAL_BOOKING',
      proposalId: req3Proposals[0]._id,
      professionalName: req3Proposals[0].professionalName,
      quoteAmount: req3Proposals[0].quoteAmount,
      reason: 'Confirmed black-tie quartet for executive dinner.',
      actorRole: 'CLIENT',
      actorName: req3.clientName,
      occurredAt: hoursAgo(36),
    },
  ]);

  return {
    requirementsSeeded: 3,
    proposalsSeeded: req1Proposals.length + req2Proposals.length + req3Proposals.length,
  };
}
