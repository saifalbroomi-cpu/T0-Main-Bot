import { NextResponse } from 'next/server';
import { connectDashboardDb } from '../../../_lib/db';
import ArkSettings from '../../../../../../models/ArkSettings';
import ArkCategory from '../../../../../../models/ArkCategory';
import ArkGuide from '../../../../../../models/ArkGuide';
import arkDatabase from '../../../../../../utils/arkDatabase';

const {
  createId,
  enableArkDatabase,
  getOrCreateArkSettings,
  normalizeCategoryInput,
  normalizeGuideInput,
  normalizeSettingsInput,
  seedStarterCategories,
} = arkDatabase;

function assertGuildId(guildId) {
  if (!/^\d{5,32}$/.test(String(guildId || ''))) {
    throw new Error('Invalid guild ID.');
  }
}

function serializeSettings(settings) {
  return {
    enabled: Boolean(settings.enabled),
    defaultVisibility: settings.defaultVisibility || 'ephemeral',
    allowedChannelIds: settings.allowedChannelIds || [],
    allowedRoleIds: settings.allowedRoleIds || [],
    embedColor: settings.embedColor || '#5865F2',
    moduleTitle: settings.moduleTitle || 'T-0 ARK Database',
    moduleDescription: settings.moduleDescription || 'Select a category below to view ARK guides.',
  };
}

function serializeCategory(category) {
  return {
    categoryId: category.categoryId,
    name: category.name,
    emoji: category.emoji,
    description: category.description,
    visible: category.visible !== false,
    sortOrder: category.sortOrder || 0,
    createdAt: category.createdAt,
    updatedAt: category.updatedAt,
  };
}

function serializeGuide(guide) {
  return {
    guideId: guide.guideId,
    categoryId: guide.categoryId,
    title: guide.title,
    subtitle: guide.subtitle || '',
    questionText: guide.questionText || '',
    mapName: guide.mapName || '',
    locationName: guide.locationName || '',
    coordinates: guide.coordinates || '',
    description: guide.description || '',
    recommendedDino: guide.recommendedDino || '',
    recommendedTool: guide.recommendedTool || '',
    dangerLevel: guide.dangerLevel || '',
    tips: guide.tips || [],
    codeBlock: guide.codeBlock || '',
    codeLanguage: guide.codeLanguage || '',
    imageUrl: guide.imageUrl || '',
    thumbnailUrl: guide.thumbnailUrl || '',
    footerText: guide.footerText || '',
    buttonLabel: guide.buttonLabel || '',
    extraFields: guide.extraFields || [],
    visible: guide.visible !== false,
    sortOrder: guide.sortOrder || 0,
    createdAt: guide.createdAt,
    updatedAt: guide.updatedAt,
  };
}

async function loadArkData(guildId) {
  const [settings, categories, guides] = await Promise.all([
    getOrCreateArkSettings(guildId),
    ArkCategory.find({ guildId }).sort({ sortOrder: 1, name: 1 }).lean(),
    ArkGuide.find({ guildId }).sort({ categoryId: 1, sortOrder: 1, title: 1 }).lean(),
  ]);

  return {
    settings: serializeSettings(settings),
    categories: categories.map(serializeCategory),
    guides: guides.map(serializeGuide),
  };
}

export async function GET(_request, { params }) {
  try {
    await connectDashboardDb();
    const guildId = params.guildId;
    assertGuildId(guildId);
    return NextResponse.json(await loadArkData(guildId));
  } catch (err) {
    return NextResponse.json({ ok: false, error: err.message || 'Failed to load ARK Database.' }, { status: 400 });
  }
}

export async function PUT(request, { params }) {
  try {
    await connectDashboardDb();
    const guildId = params.guildId;
    assertGuildId(guildId);
    const body = await request.json();
    const action = body.action || 'settings';

    if (action === 'settings') {
      const settings = normalizeSettingsInput(body.settings || body);
      if (settings.enabled) {
        await enableArkDatabase(guildId, settings);
      } else {
        await ArkSettings.findOneAndUpdate({ guildId }, { $set: { guildId, ...settings } }, { upsert: true });
      }
    }

    if (action === 'category') {
      const categoryId = String(body.categoryId || '').trim();
      if (!categoryId) throw new Error('Missing category ID.');
      const update = normalizeCategoryInput(body.category || body);
      if (!update.name) throw new Error('Category name is required.');
      await ArkCategory.findOneAndUpdate({ guildId, categoryId }, { $set: update }, { new: true });
    }

    if (action === 'guide') {
      const guideId = String(body.guideId || '').trim();
      if (!guideId) throw new Error('Missing guide ID.');
      const update = normalizeGuideInput(body.guide || body);
      if (!update.categoryId || !update.title) throw new Error('Guide category and title are required.');
      await ArkGuide.findOneAndUpdate({ guildId, guideId }, { $set: update }, { new: true });
    }

    if (action === 'reorderCategories') {
      const ordered = Array.isArray(body.categoryIds) ? body.categoryIds : [];
      await Promise.all(ordered.map((categoryId, index) => (
        ArkCategory.updateOne({ guildId, categoryId }, { $set: { sortOrder: index } })
      )));
    }

    if (action === 'reorderGuides') {
      const ordered = Array.isArray(body.guideIds) ? body.guideIds : [];
      await Promise.all(ordered.map((guideId, index) => (
        ArkGuide.updateOne({ guildId, guideId }, { $set: { sortOrder: index } })
      )));
    }

    return NextResponse.json({ ok: true, ...(await loadArkData(guildId)) });
  } catch (err) {
    return NextResponse.json({ ok: false, error: err.message || 'Failed to save ARK Database.' }, { status: 400 });
  }
}

export async function POST(request, { params }) {
  try {
    await connectDashboardDb();
    const guildId = params.guildId;
    assertGuildId(guildId);
    const body = await request.json();
    const action = body.action || 'createGuide';

    if (action === 'seed') {
      await seedStarterCategories(guildId);
    }

    if (action === 'createCategory') {
      const category = normalizeCategoryInput(body.category || body, await ArkCategory.countDocuments({ guildId }));
      if (!category.name) throw new Error('Category name is required.');
      await ArkCategory.create({ guildId, categoryId: createId('cat'), ...category });
    }

    if (action === 'createGuide') {
      const guide = normalizeGuideInput(body.guide || body, await ArkGuide.countDocuments({ guildId, categoryId: body.categoryId }));
      if (!guide.categoryId || !guide.title) throw new Error('Guide category and title are required.');
      await ArkGuide.create({ guildId, guideId: createId('guide'), ...guide });
    }

    if (action === 'duplicateGuide') {
      const source = await ArkGuide.findOne({ guildId, guideId: body.guideId }).lean();
      if (!source) throw new Error('Guide not found.');
      const { _id, guideId, createdAt, updatedAt, __v, ...copy } = source;
      await ArkGuide.create({
        ...copy,
        guildId,
        guideId: createId('guide'),
        title: `${source.title} Copy`.slice(0, 180),
        sortOrder: (Number(source.sortOrder) || 0) + 1,
      });
    }

    return NextResponse.json({ ok: true, ...(await loadArkData(guildId)) });
  } catch (err) {
    return NextResponse.json({ ok: false, error: err.message || 'Failed to create ARK Database item.' }, { status: 400 });
  }
}

export async function DELETE(request, { params }) {
  try {
    await connectDashboardDb();
    const guildId = params.guildId;
    assertGuildId(guildId);
    const { searchParams } = new URL(request.url);
    const type = searchParams.get('type');
    const id = searchParams.get('id');

    if (type === 'category') {
      await ArkCategory.deleteOne({ guildId, categoryId: id });
      await ArkGuide.deleteMany({ guildId, categoryId: id });
    } else if (type === 'guide') {
      await ArkGuide.deleteOne({ guildId, guideId: id });
    } else {
      throw new Error('Invalid delete type.');
    }

    return NextResponse.json({ ok: true, ...(await loadArkData(guildId)) });
  } catch (err) {
    return NextResponse.json({ ok: false, error: err.message || 'Failed to delete ARK Database item.' }, { status: 400 });
  }
}
